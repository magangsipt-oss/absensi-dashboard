import { NextResponse } from "next/server";
import { prisma } from "../../../../../../lib/attendance-store";
import { logActivity } from "../../../../../../lib/activity-log";
import { assertProductionDatabaseTarget } from "../../../../../../lib/database-safety";
import { hashEmailToken } from "../../../../../../lib/admin-profile";

/** Verifikasi email dari tautan. Tidak perlu masuk: token rahasia sudah cukup. Body: { token }. */
export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const { token } = await request.json().catch(() => ({}));
    if (typeof token !== "string" || token.length < 20 || token.length > 100) {
      return NextResponse.json({ error: "Tautan verifikasi tidak valid." }, { status: 400 });
    }
    const profile = await prisma.adminProfile.findUnique({ where: { emailTokenHash: hashEmailToken(token) } });
    if (!profile?.pendingEmail || !profile.emailTokenExpiresAt || profile.emailTokenExpiresAt < new Date()) {
      return NextResponse.json({ error: "Tautan sudah kedaluwarsa atau sudah dipakai. Kirim ulang dari halaman profil." }, { status: 400 });
    }
    await prisma.adminProfile.update({
      where: { adminId: profile.adminId },
      data: {
        email: profile.pendingEmail,
        emailVerifiedAt: new Date(),
        pendingEmail: null,
        emailTokenHash: null,
        emailTokenExpiresAt: null,
      },
    });
    const account = profile.adminId === 0
      ? null
      : await prisma.adminAccount.findUnique({ where: { id: profile.adminId }, select: { name: true } });
    const name = profile.adminId === 0 ? profile.displayName || "Admin" : account?.name ?? "Admin";
    await logActivity({ category: "admin", action: "email_verified", actor: { type: "admin", name }, message: `memverifikasi email ${profile.pendingEmail}`, request });
    return NextResponse.json({ ok: true, email: profile.pendingEmail });
  } catch (error) {
    console.error("Verifikasi email gagal:", error);
    return NextResponse.json({ error: "Gagal memverifikasi email." }, { status: 500 });
  }
}
