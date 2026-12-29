import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "./attendance-store";
import { getSessionAdmin, type SessionAdmin } from "./admin-session";
import { assertProductionDatabaseTarget } from "./database-safety";
import { isMailConfigured } from "./mailer";

/** Jalankan handler hanya untuk admin yang sedang masuk. */
export async function withAdminSession(handler: (admin: SessionAdmin) => Promise<Response>) {
  try {
    await assertProductionDatabaseTarget();
    const admin = await getSessionAdmin();
    if (!admin) return NextResponse.json({ error: "Silakan masuk sebagai admin." }, { status: 401 });
    return await handler(admin);
  } catch (error) {
    console.error("Admin profile request failed:", error);
    return NextResponse.json({ error: "Gagal memproses profil admin." }, { status: 500 });
  }
}

/** Ambil profil, buat kosong kalau belum ada. */
export function ensureProfile(adminId: number) {
  return prisma.adminProfile.upsert({ where: { adminId }, update: {}, create: { adminId } });
}

export function photoUrl(adminId: number, profile: { photoKey: string | null; updatedAt: Date } | null | undefined) {
  return profile?.photoKey ? `/api/admin/profile/photo?id=${adminId}&v=${profile.updatedAt.getTime()}` : null;
}

/** Token verifikasi disimpan sebagai hash, jadi isi database saja tidak cukup untuk memverifikasi. */
export function hashEmailToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function isValidEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

/** Data profil untuk halaman profil. */
export async function profileView(admin: SessionAdmin) {
  const profile = await ensureProfile(admin.id);
  return {
    id: admin.id,
    username: admin.username,
    name: admin.name,
    root: admin.root,
    rootUsesServerPassword: admin.root && !profile.passwordHash,
    email: profile.email,
    emailVerifiedAt: profile.emailVerifiedAt?.toISOString() ?? null,
    pendingEmail: profile.pendingEmail,
    notifyEmail: profile.notifyEmail,
    photoUrl: photoUrl(admin.id, profile),
    mailConfigured: isMailConfigured(),
  };
}
