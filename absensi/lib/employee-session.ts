import { cookies } from "next/headers";
import { prisma } from "./attendance-store";
import {
  adminSessionCookie,
  employeeSessionCookie,
  employeeSessionStamp,
  isValidAdminToken,
  readEmployeeToken,
} from "./auth";

export type CurrentUser = { name: string; admin: boolean; employeeId: number | null };

/** Admin atau pegawai yang sedang masuk, atau null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const store = await cookies();
  if (isValidAdminToken(store.get(adminSessionCookie)?.value)) {
    return { name: "Admin", admin: true, employeeId: null };
  }
  const employeeId = await getSessionEmployeeId();
  if (!employeeId) return null;
  const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { name: true } });
  return employee ? { name: employee.name, admin: false, employeeId } : null;
}

/**
 * Id pegawai dari cookie sesi, atau null kalau belum masuk / sesi tidak berlaku.
 * Pegawai yang sidik jarinya sudah tidak termap otomatis keluar.
 */
export async function getSessionEmployeeId() {
  const store = await cookies();
  return readEmployeeToken(store.get(employeeSessionCookie)?.value, async (employeeId) => {
    const employee = await prisma.employee.findFirst({
      where: { id: employeeId, fingerprintMappings: { some: {} } },
      select: { email: true, pinHash: true },
    });
    return employee ? employeeSessionStamp(employee) : null;
  });
}
