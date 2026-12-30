import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/attendance-store";
import { logActivity } from "../../../../../lib/activity-log";
import { hashPin } from "../../../../../lib/auth";
import { employeePasswordMatches, startEmployeeSession } from "../../../../../lib/employee-login";
import { minEmployeePasswordLength, withEmployeeSession } from "../../../../../lib/employee-profile";

/**
 * Pegawai mengganti password sendiri. Body: { currentPassword, newPassword }.
 * Password lama = password yang dipakai untuk masuk (email / nama panggilan kalau belum pernah diganti).
 * Setelah diganti, email / nama panggilan tidak berlaku lagi dan sesi di perangkat lain otomatis keluar.
 */
export async function POST(request: Request) {
  return withEmployeeSession(async (employee) => {
    const { currentPassword, newPassword } = await request.json().catch(() => ({}));
    if (typeof currentPassword !== "string" || !(await employeePasswordMatches(employee, currentPassword))) {
      return NextResponse.json({ error: "Password lama salah." }, { status: 400 });
    }
    if (typeof newPassword !== "string" || newPassword.length < minEmployeePasswordLength || newPassword.length > 200) {
      return NextResponse.json({ error: `Password baru minimal ${minEmployeePasswordLength} karakter.` }, { status: 400 });
    }
    if (newPassword.trim() !== newPassword) {
      return NextResponse.json({ error: "Password baru tidak boleh diawali atau diakhiri spasi." }, { status: 400 });
    }
    if (newPassword === currentPassword) {
      return NextResponse.json({ error: "Password baru harus berbeda dari yang lama." }, { status: 400 });
    }
    const passwordHash = await hashPin(newPassword);
    await prisma.employee.update({ where: { id: employee.id }, data: { passwordHash, pinFailedCount: 0, pinLockedUntil: null } });
    await startEmployeeSession({ ...employee, passwordHash });
    await logActivity({
      category: "auth",
      action: "password_changed",
      actor: { type: "employee", name: employee.name },
      message: "mengganti password sendiri",
      request,
    });
    return NextResponse.json({ ok: true });
  });
}
