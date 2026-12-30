import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;

export const employeeSessionCookie = "absensi_pegawai";
export const adminSessionCookie = "absensi_admin";
export const employeeSessionSeconds = 7 * 24 * 60 * 60;
export const adminSessionSeconds = 12 * 60 * 60;
export const pinMaxAttempts = 5;
export const pinLockMinutes = 15;

export class AuthConfigurationError extends Error {}

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) throw new AuthConfigurationError("SESSION_SECRET belum diatur di server.");
  return secret;
}

function sign(value: string) {
  return createHmac("sha256", getSessionSecret()).update(value).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{6}$/.test(pin);
}

/** Hash scrypt untuk PIN pegawai dan password admin. */
export async function hashPin(pin: string) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(pin, salt, 32);
  return `scrypt:${salt.toString("base64url")}:${hash.toString("base64url")}`;
}

export async function verifyPin(pin: string, stored: string) {
  const [kind, salt, hash] = stored.split(":");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const actual = await scryptAsync(pin, Buffer.from(salt, "base64url"), 32);
  return safeEqual(actual.toString("base64url"), hash);
}

/**
 * Token pegawai: `<id>.<kedaluwarsa>.<tanda>`. Tanda ikut memakai `stamp` (email + hash PIN),
 * jadi mengganti email atau PIN otomatis mengeluarkan semua sesi lama.
 */
export function createEmployeeToken(employeeId: number, stamp: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + employeeSessionSeconds;
  const body = `${employeeId}.${expiresAt}`;
  return `${body}.${sign(`employee.${body}.${stamp}`)}`;
}

/** Mengembalikan id pegawai dari token, atau null. `getStamp` membaca stamp terbaru dari database (null = tidak boleh masuk). */
export async function readEmployeeToken(
  token: string | undefined,
  getStamp: (employeeId: number) => Promise<string | null>
) {
  const [id, expiresAt, signature] = (token ?? "").split(".");
  const employeeId = Number(id);
  if (!Number.isInteger(employeeId) || employeeId < 1 || !signature) return null;
  if (Number(expiresAt) < Date.now() / 1000) return null;
  const stamp = await getStamp(employeeId);
  if (!stamp) return null;
  return safeEqual(signature, sign(`employee.${id}.${expiresAt}.${stamp}`)) ? employeeId : null;
}

export function verifyAdminPassword(password: unknown) {
  const expected = process.env.ADMIN_PASSWORD ?? "";
  return expected.length > 0 && typeof password === "string" && safeEqual(password, expected);
}

/**
 * Token admin: `<adminId>.<kedaluwarsa>.<tanda>`. adminId 0 = admin utama (ADMIN_PASSWORD).
 * Tanda ikut memakai `stamp` (hash password), jadi ganti password atau hapus akun langsung mengeluarkan sesinya.
 */
export function createAdminToken(adminId: number, stamp: string) {
  const expiresAt = Math.floor(Date.now() / 1000) + adminSessionSeconds;
  const body = `${adminId}.${expiresAt}`;
  return `${body}.${sign(`admin.${body}.${stamp}`)}`;
}

/** Mengembalikan id admin dari token, atau null. `getStamp` membaca stamp terbaru (null = akun tidak ada). */
export async function readAdminToken(
  token: string | undefined,
  getStamp: (adminId: number) => Promise<string | null>
) {
  const [id, expiresAt, signature] = (token ?? "").split(".");
  const adminId = Number(id);
  if (!Number.isInteger(adminId) || adminId < 0 || !signature) return null;
  if (Number(expiresAt) < Date.now() / 1000) return null;
  const stamp = await getStamp(adminId);
  if (!stamp) return null;
  return safeEqual(signature, sign(`admin.${id}.${expiresAt}.${stamp}`)) ? adminId : null;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

/**
 * Stamp sesi pegawai: berubah kalau email, PIN, atau password sendiri berubah.
 * Bagian password hanya ditambah kalau ada, supaya sesi lama pegawai tanpa password sendiri tetap berlaku.
 */
export function employeeSessionStamp(employee: { email: string; pinHash: string | null; passwordHash?: string | null }) {
  const base = `${employee.email.trim().toLowerCase()}|${employee.pinHash ?? ""}`;
  return employee.passwordHash ? `${base}|${employee.passwordHash}` : base;
}

/** Huruf kecil dan spasi dirapikan, untuk mencocokkan nama / email saat login. */
export function normalizeLoginText(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}
