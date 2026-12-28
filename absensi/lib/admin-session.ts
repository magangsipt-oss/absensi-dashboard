import { cookies } from "next/headers";
import { prisma } from "./attendance-store";
import {
  AuthConfigurationError,
  adminSessionCookie,
  adminSessionSeconds,
  createAdminToken,
  readAdminToken,
  sessionCookieOptions,
  verifyAdminPassword,
  verifyPin,
} from "./auth";

/** Username admin utama. Passwordnya ADMIN_PASSWORD di server, tidak bisa dihapus dari web. */
export const rootAdminUsername = "admin";

export type SessionAdmin = { id: number; username: string; name: string; root: boolean };

const rootAdmin: SessionAdmin = { id: 0, username: rootAdminUsername, name: "Admin", root: true };

export function normalizeAdminUsername(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** 3–40 karakter: huruf kecil, angka, titik, garis bawah, atau strip. */
export function isValidAdminUsername(username: string) {
  return /^[a-z0-9._-]{3,40}$/.test(username) && username !== rootAdminUsername;
}

export const minAdminPasswordLength = 8;

async function findAdmin(adminId: number): Promise<{ admin: SessionAdmin; stamp: string } | null> {
  if (adminId === 0) {
    const password = process.env.ADMIN_PASSWORD;
    return password ? { admin: rootAdmin, stamp: `root:${password}` } : null;
  }
  const account = await prisma.adminAccount.findUnique({ where: { id: adminId } });
  if (!account) return null;
  return {
    admin: { id: account.id, username: account.username, name: account.name, root: false },
    stamp: account.passwordHash,
  };
}

/** Admin yang sedang masuk, atau null. */
export async function getSessionAdmin(): Promise<SessionAdmin | null> {
  const store = await cookies();
  try {
    const found: { admin?: SessionAdmin } = {};
    const adminId = await readAdminToken(store.get(adminSessionCookie)?.value, async (id) => {
      const result = await findAdmin(id);
      found.admin = result?.admin;
      return result?.stamp ?? null;
    });
    return adminId === null ? null : found.admin ?? null;
  } catch (error) {
    if (error instanceof AuthConfigurationError) return null;
    throw error;
  }
}

/** True kalau username ini milik akun admin (bukan pegawai). */
export async function isAdminUsername(value: unknown) {
  const username = normalizeAdminUsername(value);
  if (!username) return false;
  if (username === rootAdminUsername) return true;
  return (await prisma.adminAccount.count({ where: { username } })) > 0;
}

/** Cek username + password admin. Mengembalikan admin, atau null kalau salah. */
export async function authenticateAdmin(usernameValue: unknown, password: unknown) {
  const username = normalizeAdminUsername(usernameValue) || rootAdminUsername;
  if (typeof password !== "string" || !password) return null;
  if (username === rootAdminUsername) {
    return verifyAdminPassword(password) ? rootAdmin : null;
  }
  const account = await prisma.adminAccount.findUnique({ where: { username } });
  if (!account || !(await verifyPin(password, account.passwordHash))) return null;
  return { id: account.id, username: account.username, name: account.name, root: false } satisfies SessionAdmin;
}

/** Pasang cookie sesi admin. */
export async function startAdminSession(admin: SessionAdmin) {
  const found = await findAdmin(admin.id);
  if (!found) throw new AuthConfigurationError("Akun admin tidak ditemukan.");
  const store = await cookies();
  store.set(adminSessionCookie, createAdminToken(admin.id, found.stamp), {
    ...sessionCookieOptions,
    maxAge: adminSessionSeconds,
  });
}
