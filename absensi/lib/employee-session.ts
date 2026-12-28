import { cookies } from "next/headers";
import { prisma } from "./attendance-store";
import { employeeSessionCookie, employeeSessionStamp, readEmployeeToken } from "./auth";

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
