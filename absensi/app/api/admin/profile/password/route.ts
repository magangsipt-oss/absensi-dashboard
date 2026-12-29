import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/attendance-store";
import { logActivity } from "../../../../../lib/activity-log";
import { hashPin } from "../../../../../lib/auth";
import { ensureProfile, withAdminSession } from "../../../../../lib/admin-profile";
import { minAdminPasswordLength, startAdminSession, verifyAdminAccountPassword } from "../../../../../lib/admin-session";

/** Ganti password sendiri. Body: { currentPassword, newPassword }. Sesi lain milik admin ini otomatis keluar. */
export async function POST(request: Request) {
  return withAdminSession(async (admin) => {
    const { currentPassword, newPassword } = await request.json().catch(() => ({}));
    if (!(await verifyAdminAccountPassword(admin.id, currentPassword))) {
      return NextResponse.json({ error: "Password lama salah." }, { status: 400 });
    }
    if (typeof newPassword !== "string" || newPassword.length < minAdminPasswordLength || newPassword.length > 200) {
      return NextResponse.json({ error: `Password baru minimal ${minAdminPasswordLength} karakter.` }, { status: 400 });
    }
    if (newPassword === currentPassword) {
      return NextResponse.json({ error: "Password baru harus berbeda dari yang lama." }, { status: 400 });
    }
    const passwordHash = await hashPin(newPassword);
    if (admin.root) {
      await ensureProfile(0);
      await prisma.adminProfile.update({ where: { adminId: 0 }, data: { passwordHash } });
    } else {
      await prisma.adminAccount.update({ where: { id: admin.id }, data: { passwordHash } });
    }
    // Stamp sesi berubah: pasang cookie baru supaya perangkat ini tetap masuk.
    await startAdminSession(admin);
    await logActivity({ category: "admin", action: "password_changed", actor: { type: "admin", name: admin.name }, message: "mengganti password sendiri", request });
    return NextResponse.json({ ok: true });
  });
}
