import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "./attendance-store";
import { logActivity } from "./activity-log";
import {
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
} from "./auth";

export const loginError = "ID atau password salah.";

/**
 * Login pegawai. ID = nama / nama panggilan / email pegawai yang sidik jarinya sudah termap.
 * Password = email atau nama panggilan pegawai itu (atau PIN kalau admin sudah mengatur PIN).
 * Kalau berhasil, cookie sesi pegawai dipasang.
 */
export async function loginEmployee(username: unknown, password: unknown, request?: Request) {
  if (typeof username !== "string" || !username.trim() || typeof password !== "string" || !password.trim()) {
    return NextResponse.json({ error: "Isi ID dan password." }, { status: 400 });
  }

  const logFailure = (message: string) =>
    logActivity({ category: "auth", action: "login_failed", actor: { type: "guest", name: username.trim() }, message, request });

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
  if (candidates.length === 0) {
    await logFailure("gagal masuk: ID tidak dikenal");
    return NextResponse.json({ error: loginError }, { status: 401 });
  }

  const now = new Date();
  const open = candidates.filter((employee) => !employee.pinLockedUntil || employee.pinLockedUntil <= now);
  if (open.length === 0) {
    await logFailure("diblokir sementara: terlalu banyak password salah");
    return NextResponse.json(
      { error: `Terlalu banyak password salah. Coba lagi ${pinLockMinutes} menit lagi.` },
      { status: 429 }
    );
  }

  const loginPassword = normalizeLoginText(password);
  let employee: (typeof open)[number] | undefined;
  for (const candidate of open) {
    const textMatches = [candidate.email, candidate.nickname].some(
      (value) => value.trim() !== "" && normalizeLoginText(value) === loginPassword
    );
    const pinMatches = !textMatches && candidate.pinHash && isValidPin(password)
      ? await verifyPin(password, candidate.pinHash)
      : false;
    if (textMatches || pinMatches) {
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
    await logFailure("gagal masuk: password salah");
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
  await logActivity({ category: "auth", action: "login", actor: { type: "employee", name: employee.name }, message: "masuk", request });
  return NextResponse.json({ ok: true, role: "employee" });
}
