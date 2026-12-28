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
  employeeSessionStamp,
  isValidPin,
  normalizeLoginText,
  pinLockMinutes,
  pinMaxAttempts,
  sessionCookieOptions,
  verifyPin,
} from "../../../../lib/auth";
import { getSessionEmployeeId } from "../../../../lib/employee-session";

const loginError = "ID atau password salah.";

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

/**
 * Login pegawai. ID = nama / nama panggilan / email pegawai yang sidik jarinya sudah termap.
 * Password = email pegawai itu (atau PIN kalau admin sudah mengatur PIN).
 */
export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const body = await request.json().catch(() => ({}));
    // `email` / `pin` = nama kolom lama, dipakai tab yang dibuka sebelum update.
    const username = body.username ?? body.email;
    const password = body.password ?? body.pin;
    if (typeof username !== "string" || !username.trim() || typeof password !== "string" || !password.trim()) {
      return NextResponse.json({ error: "Isi ID dan password." }, { status: 400 });
    }

    const loginName = normalizeLoginText(username);
    const employees = await prisma.employee.findMany({
      where: { fingerprintMappings: { some: {} } },
      select: { id: true, name: true, nickname: true, email: true, pinHash: true, pinFailedCount: true, pinLockedUntil: true },
    });
    const candidates = employees.filter((employee) =>
      [employee.name, employee.nickname, employee.email].some(
        (value) => value && normalizeLoginText(value) === loginName
      )
    );
    if (candidates.length === 0) return NextResponse.json({ error: loginError }, { status: 401 });

    const now = new Date();
    const open = candidates.filter((employee) => !employee.pinLockedUntil || employee.pinLockedUntil <= now);
    if (open.length === 0) {
      return NextResponse.json(
        { error: `Terlalu banyak password salah. Coba lagi ${pinLockMinutes} menit lagi.` },
        { status: 429 }
      );
    }

    const loginPassword = normalizeLoginText(password);
    let employee: (typeof open)[number] | undefined;
    for (const candidate of open) {
      const emailMatches = normalizeLoginText(candidate.email) === loginPassword;
      const pinMatches = !emailMatches && candidate.pinHash && isValidPin(password)
        ? await verifyPin(password, candidate.pinHash)
        : false;
      if (emailMatches || pinMatches) {
        employee = candidate;
        break;
      }
    }

    if (!employee) {
      await Promise.all(
        open.map((candidate) => {
          const failed = candidate.pinFailedCount + 1;
          return prisma.employee.update({
            where: { id: candidate.id },
            data: failed >= pinMaxAttempts
              ? { pinFailedCount: 0, pinLockedUntil: new Date(Date.now() + pinLockMinutes * 60 * 1000) }
              : { pinFailedCount: failed },
          });
        })
      );
      return NextResponse.json({ error: loginError }, { status: 401 });
    }

    await prisma.employee.update({
      where: { id: employee.id },
      data: { pinFailedCount: 0, pinLockedUntil: null },
    });
    const store = await cookies();
    store.set(employeeSessionCookie, createEmployeeToken(employee.id, employeeSessionStamp(employee)), {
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
