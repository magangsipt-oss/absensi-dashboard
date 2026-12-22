import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "../../../../lib/attendance-store";
import { assertProductionDatabaseTarget } from "../../../../lib/database-safety";
import { getAttendanceDayBounds } from "../../../../lib/attendance-calendar";
import {
  AuthConfigurationError,
  createEmployeeToken,
  employeeSessionCookie,
  employeeSessionSeconds,
  isValidPin,
  pinLockMinutes,
  pinMaxAttempts,
  sessionCookieOptions,
  verifyPin,
} from "../../../../lib/auth";
import { getSessionEmployeeId } from "../../../../lib/employee-session";

const loginError = "Email atau PIN salah.";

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

    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, name: true, nickname: true, email: true, department: true },
    });
    if (!employee) return NextResponse.json({ employee: null });
    return NextResponse.json({ employee, today: await getTodayAttendance(employee.id) });
  } catch (error) {
    return configError(error);
  }
}

export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const { email, pin } = await request.json().catch(() => ({}));
    if (typeof email !== "string" || !email.trim() || !isValidPin(pin)) {
      return NextResponse.json({ error: "Isi email dan PIN 6 angka." }, { status: 400 });
    }

    const employee = await prisma.employee.findFirst({
      where: { email: { equals: email.trim(), mode: "insensitive" } },
      select: { id: true, pinHash: true, pinFailedCount: true, pinLockedUntil: true },
    });
    if (!employee) return NextResponse.json({ error: loginError }, { status: 401 });
    if (employee.pinLockedUntil && employee.pinLockedUntil > new Date()) {
      return NextResponse.json(
        { error: `Terlalu banyak PIN salah. Coba lagi ${pinLockMinutes} menit lagi.` },
        { status: 429 }
      );
    }
    if (!employee.pinHash) {
      return NextResponse.json({ error: "PIN belum diatur. Minta admin mengatur PIN Anda." }, { status: 403 });
    }

    if (!(await verifyPin(pin, employee.pinHash))) {
      const failed = employee.pinFailedCount + 1;
      const locked = failed >= pinMaxAttempts;
      await prisma.employee.update({
        where: { id: employee.id },
        data: locked
          ? { pinFailedCount: 0, pinLockedUntil: new Date(Date.now() + pinLockMinutes * 60 * 1000) }
          : { pinFailedCount: failed },
      });
      return NextResponse.json({ error: loginError }, { status: 401 });
    }

    await prisma.employee.update({
      where: { id: employee.id },
      data: { pinFailedCount: 0, pinLockedUntil: null },
    });
    const store = await cookies();
    store.set(employeeSessionCookie, createEmployeeToken(employee.id, employee.pinHash), {
      ...sessionCookieOptions,
      maxAge: employeeSessionSeconds,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return configError(error);
  }
}

export async function DELETE() {
  const store = await cookies();
  store.delete(employeeSessionCookie);
  return NextResponse.json({ ok: true });
}
