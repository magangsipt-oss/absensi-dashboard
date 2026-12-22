import { cookies } from "next/headers";
import { prisma } from "./attendance-store";
import { employeeSessionCookie, readEmployeeToken } from "./auth";

/** Id pegawai dari cookie sesi, atau null kalau belum masuk / sesi tidak berlaku. */
export async function getSessionEmployeeId() {
  const store = await cookies();
  return readEmployeeToken(store.get(employeeSessionCookie)?.value, async (employeeId) => {
    const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { pinHash: true } });
    return employee?.pinHash ?? null;
  });
}
