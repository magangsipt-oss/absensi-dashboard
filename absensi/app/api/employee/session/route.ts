import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "../../../../lib/attendance-store";
import { assertProductionDatabaseTarget } from "../../../../lib/database-safety";
import { getAttendanceDayBounds } from "../../../../lib/attendance-calendar";
import { AuthConfigurationError, employeeSessionCookie } from "../../../../lib/auth";
import { loginEmployee } from "../../../../lib/employee-login";
import { logActivity } from "../../../../lib/activity-log";
import { getSessionEmployeeId } from "../../../../lib/employee-session";
import { employeePhotoUrl } from "../../../../lib/employee-profile";

async function getTodayAttendance(employeeId: number) {
  const { start, end } = getAttendanceDayBounds(new Date());
  const records = await prisma.attendanceRecord.findMany({
    where: { employeeId, checkedAt: { gte: start, lt: end } },
    orderBy: { checkedAt: "asc" },
    select: { status: true, time: true, note: true },
  });
  return {
    masuk: records.find((record) => record.status === "Hadir" || record.status === "Terlambat") ?? null,
    pulang: records.find((record) => record.status === "Pulang") ?? null,
    lainnya: records.findLast((record) => record.status === "Izin" || record.status === "Alpha") ?? null,
  };
}

function configError(error: unknown) {
  if (error instanceof AuthConfigurationError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }
  throw error;
}

export async function GET() {
  try {
    await assertProductionDatabaseTarget();
    const employeeId = await getSessionEmployeeId();
    if (!employeeId) return NextResponse.json({ employee: null });

    const found = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        name: true,
        nickname: true,
        email: true,
        department: true,
        nim: true,
        passwordHash: true,
        photoKey: true,
        photoUpdatedAt: true,
      },
    });
    if (!found) return NextResponse.json({ employee: null });
    const { passwordHash, photoKey, photoUpdatedAt, ...rest } = found;
    const employee = {
      ...rest,
      hasOwnPassword: Boolean(passwordHash),
      photoUrl: employeePhotoUrl({ id: found.id, photoKey, photoUpdatedAt }),
    };
    return NextResponse.json({ employee, today: await getTodayAttendance(employee.id) });
  } catch (error) {
    return configError(error);
  }
}

/** Login pegawai. Lihat `loginEmployee`. */
export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const body = await request.json().catch(() => ({}));
    // `email` / `pin` = nama kolom lama, dipakai tab yang dibuka sebelum update.
    return await loginEmployee(body.username ?? body.email, body.password ?? body.pin, request);
  } catch (error) {
    return configError(error);
  }
}

export async function DELETE(request: Request) {
  const employeeId = await getSessionEmployeeId().catch(() => null);
  const employee = employeeId
    ? await prisma.employee.findUnique({ where: { id: employeeId }, select: { name: true } })
    : null;
  const store = await cookies();
  store.delete(employeeSessionCookie);
  if (employee) {
    await logActivity({ category: "auth", action: "logout", actor: { type: "employee", name: employee.name }, message: "keluar", request });
  }
  return NextResponse.json({ ok: true });
}
