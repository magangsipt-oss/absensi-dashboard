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

/** Username admin utama. Password awalnya ADMIN_PASSWORD di server; bisa diganti dari halaman profil. */
export const rootAdminUsername = "admin";

export type SessionAdmin = { id: number; username: string; name: string; root: boolean };

export function normalizeAdminUsername(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** 3–40 karakter: huruf kecil, angka, titik, garis bawah, atau strip. */
export function isValidAdminUsername(username: string) {
  return /^[a-z0-9._-]{3,40}$/.test(username) && username !== rootAdminUsername;
}

export const minAdminPasswordLength = 8;

/** Admin + stamp sesinya. Stamp berubah kalau password berubah, jadi sesi lama otomatis keluar. */
async function findAdmin(adminId: number): Promise<{ admin: SessionAdmin; stamp: string } | null> {
  if (adminId === 0) {
    const profile = await prisma.adminProfile.findUnique({
      where: { adminId: 0 },
      select: { displayName: true, passwordHash: true },
    });
    const secret = profile?.passwordHash ?? process.env.ADMIN_PASSWORD;
    if (!secret) return null;
    return {
      admin: { id: 0, username: rootAdminUsername, name: profile?.displayName || "Admin", root: true },
      stamp: `root:${secret}`,
    };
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

/** Cek password admin tertentu (dipakai login dan ganti password). */
export async function verifyAdminAccountPassword(adminId: number, password: unknown) {
  if (typeof password !== "string" || !password) return false;
  if (adminId === 0) {
    const profile = await prisma.adminProfile.findUnique({ where: { adminId: 0 }, select: { passwordHash: true } });
    return profile?.passwordHash ? verifyPin(password, profile.passwordHash) : verifyAdminPassword(password);
  }
  const account = await prisma.adminAccount.findUnique({ where: { id: adminId }, select: { passwordHash: true } });
  return account ? verifyPin(password, account.passwordHash) : false;
}

/** Cek username + password admin. Mengembalikan admin, atau null kalau salah. */
export async function authenticateAdmin(usernameValue: unknown, password: unknown) {
  const username = normalizeAdminUsername(usernameValue) || rootAdminUsername;
  const adminId =
    username === rootAdminUsername
      ? 0
      : (await prisma.adminAccount.findUnique({ where: { username }, select: { id: true } }))?.id;
  if (adminId === undefined || !(await verifyAdminAccountPassword(adminId, password))) return null;
  return (await findAdmin(adminId))?.admin ?? null;
}

/** Password admin utama sudah diganti lewat web (tidak lagi memakai ADMIN_PASSWORD). */
export async function hasRootPasswordOverride() {
  const profile = await prisma.adminProfile.findUnique({ where: { adminId: 0 }, select: { passwordHash: true } });
  return Boolean(profile?.passwordHash);
}

/** Pasang (atau perbarui) cookie sesi admin. Panggil lagi setelah password diganti. */
export async function startAdminSession(admin: SessionAdmin) {
  const found = await findAdmin(admin.id);
  if (!found) throw new AuthConfigurationError("Akun admin tidak ditemukan.");
  const store = await cookies();
  store.set(adminSessionCookie, createAdminToken(admin.id, found.stamp), {
    ...sessionCookieOptions,
    maxAge: adminSessionSeconds,
  });
}
