import { NextResponse } from "next/server";
import { prisma } from "./attendance-store";
import { assertProductionDatabaseTarget } from "./database-safety";
import { getSessionEmployeeId } from "./employee-session";

/** Panjang minimal password yang diatur pegawai sendiri (sama dengan admin). */
export const minEmployeePasswordLength = 8;

const employeeSelect = {
  id: true,
  name: true,
  nickname: true,
  email: true,
  department: true,
  pinHash: true,
  passwordHash: true,
  photoKey: true,
  photoMime: true,
  photoUpdatedAt: true,
} as const;

export type ProfileEmployee = NonNullable<Awaited<ReturnType<typeof findProfileEmployee>>>;

function findProfileEmployee(id: number) {
  return prisma.employee.findUnique({ where: { id }, select: employeeSelect });
}

/** Jalankan handler hanya untuk pegawai yang sedang masuk. */
export async function withEmployeeSession(handler: (employee: ProfileEmployee) => Promise<Response>) {
  try {
    await assertProductionDatabaseTarget();
    const employeeId = await getSessionEmployeeId();
    const employee = employeeId ? await findProfileEmployee(employeeId) : null;
    if (!employee) return NextResponse.json({ error: "Silakan masuk dulu." }, { status: 401 });
    return await handler(employee);
  } catch (error) {
    console.error("Employee profile request failed:", error);
    return NextResponse.json({ error: "Gagal memproses profil." }, { status: 500 });
  }
}

export function employeePhotoUrl(employee: { id: number; photoKey: string | null; photoUpdatedAt: Date | null }) {
  return employee.photoKey ? `/api/employee/profile/photo?id=${employee.id}&v=${employee.photoUpdatedAt?.getTime() ?? 0}` : null;
}
