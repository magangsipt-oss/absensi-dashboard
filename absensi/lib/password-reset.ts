import { randomBytes } from "node:crypto";
import { prisma } from "./attendance-store";
import { logActivity } from "./activity-log";
import { hashPin } from "./auth";
import { ensureProfile, hashEmailToken, isValidEmail } from "./admin-profile";
import { minAdminPasswordLength } from "./admin-session";
import { minEmployeePasswordLength } from "./employee-profile";
import { appBaseUrl, isMailConfigured, MailNotConfiguredError, sendMail } from "./mailer";

/** Tautan reset berlaku 60 menit dan hanya sekali pakai. */
export const resetTokenMinutes = 60;
/** Jeda minimal antar-email reset untuk akun yang sama. */
const resendSeconds = 60;

type Target =
  | { kind: "employee"; id: number; name: string; loginId: string; email: string }
  | { kind: "admin"; id: number; name: string; loginId: string; email: string };

/** Akun yang memakai email ini: pegawai (sidik jari sudah termap) dan admin dengan email terverifikasi. */
async function findTargets(email: string): Promise<Target[]> {
  const [employee, profiles] = await Promise.all([
    prisma.employee.findFirst({
      where: { email, fingerprintMappings: { some: {} } },
      select: { id: true, name: true, nickname: true, email: true },
    }),
    prisma.adminProfile.findMany({
      where: { email, emailVerifiedAt: { not: null } },
      select: { adminId: true, displayName: true },
    }),
  ]);
  const targets: Target[] = [];
  if (employee) {
    targets.push({ kind: "employee", id: employee.id, name: employee.name, loginId: employee.nickname || employee.name, email: employee.email });
  }
  if (profiles.length > 0) {
    const accounts = await prisma.adminAccount.findMany({
      where: { id: { in: profiles.map((profile) => profile.adminId) } },
      select: { id: true, name: true, username: true },
    });
    for (const profile of profiles) {
      if (profile.adminId === 0) {
        targets.push({ kind: "admin", id: 0, name: profile.displayName || "Admin", loginId: "admin", email });
        continue;
      }
      const account = accounts.find((item) => item.id === profile.adminId);
      if (account) targets.push({ kind: "admin", id: account.id, name: account.name, loginId: account.username, email });
    }
  }
  return targets;
}

const ownerWhere = (target: { kind: "employee" | "admin"; id: number }) =>
  target.kind === "employee" ? { employeeId: target.id } : { adminId: target.id, employeeId: null };

/**
 * Minta tautan reset untuk sebuah email. Jawaban selalu sama apakah email terdaftar atau tidak,
 * supaya orang lain tidak bisa menebak email siapa yang terdaftar.
 * Mengembalikan tautan hanya di mode lokal tanpa SMTP (untuk dites).
 */
export async function requestPasswordReset(rawEmail: unknown, request: Request) {
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  if (!isValidEmail(email)) return { error: "Alamat email tidak valid." } as const;
  if (process.env.NODE_ENV === "production" && !isMailConfigured()) throw new MailNotConfiguredError();

  const devLinks: string[] = [];
  for (const target of await findTargets(email)) {
    const recent = await prisma.passwordReset.findFirst({
      where: { ...ownerWhere(target), createdAt: { gt: new Date(Date.now() - resendSeconds * 1000) } },
      select: { id: true },
    });
    if (recent) continue;

    const token = randomBytes(32).toString("base64url");
    const link = `${appBaseUrl(request)}/reset-password?token=${token}`;
    const row = await prisma.passwordReset.create({
      data: {
        tokenHash: hashEmailToken(token),
        employeeId: target.kind === "employee" ? target.id : null,
        adminId: target.kind === "admin" ? target.id : null,
        email,
        expiresAt: new Date(Date.now() + resetTokenMinutes * 60 * 1000),
      },
    });
    try {
      const result = await sendMail({
        to: email,
        subject: "Reset password SIPTARA",
        title: `Halo ${target.name}, buat password baru`,
        lines: [
          `Ada permintaan reset password untuk akun SIPTARA ${target.kind === "admin" ? "admin" : "pegawai"} Anda (ID masuk: ${target.loginId}).`,
          `Klik tombol di bawah dalam ${resetTokenMinutes} menit untuk membuat password baru. Tautan hanya bisa dipakai sekali.`,
          "Kalau Anda tidak meminta ini, abaikan email ini. Password Anda tidak berubah.",
        ],
        action: { label: "Buat password baru", url: link },
      });
      if (!result.delivered) devLinks.push(link);
      await logActivity({
        category: "auth",
        action: "password_reset_requested",
        actor: { type: target.kind, name: target.name },
        message: "meminta tautan reset password lewat email",
        request,
      });
    } catch (error) {
      await prisma.passwordReset.delete({ where: { id: row.id } }).catch(() => null);
      console.error("Kirim email reset password gagal:", error);
    }
  }
  return { devLinks } as const;
}

async function findUsableReset(token: unknown) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const reset = await prisma.passwordReset.findUnique({ where: { tokenHash: hashEmailToken(token) } });
  if (!reset || reset.usedAt || reset.expiresAt < new Date()) return null;
  return reset;
}

const expiredError = "Tautan sudah kedaluwarsa atau sudah dipakai. Minta tautan baru dari halaman lupa password.";

/** Info singkat untuk halaman reset: nama akun dan ID masuknya. */
export async function describeReset(token: unknown) {
  const reset = await findUsableReset(token);
  if (!reset) return null;
  const target = await targetOf(reset);
  return target ? { name: target.name, loginId: target.loginId, kind: target.kind, minLength: minLengthOf(target.kind) } : null;
}

async function targetOf(reset: { employeeId: number | null; adminId: number | null; email: string }) {
  if (reset.employeeId !== null) {
    const employee = await prisma.employee.findUnique({ where: { id: reset.employeeId }, select: { name: true, nickname: true } });
    return employee ? { kind: "employee" as const, id: reset.employeeId, name: employee.name, loginId: employee.nickname || employee.name } : null;
  }
  if (reset.adminId === null) return null;
  if (reset.adminId === 0) {
    const profile = await prisma.adminProfile.findUnique({ where: { adminId: 0 }, select: { displayName: true } });
    return { kind: "admin" as const, id: 0, name: profile?.displayName || "Admin", loginId: "admin" };
  }
  const account = await prisma.adminAccount.findUnique({ where: { id: reset.adminId }, select: { name: true, username: true } });
  return account ? { kind: "admin" as const, id: reset.adminId, name: account.name, loginId: account.username } : null;
}

const minLengthOf = (kind: "employee" | "admin") => (kind === "admin" ? minAdminPasswordLength : minEmployeePasswordLength);

/** Pasang password baru dari tautan reset. Sesi lama akun itu otomatis keluar karena stamp sesinya berubah. */
export async function completePasswordReset(token: unknown, newPassword: unknown, request: Request) {
  const reset = await findUsableReset(token);
  const target = reset ? await targetOf(reset) : null;
  if (!reset || !target) return { error: expiredError } as const;
  const minLength = minLengthOf(target.kind);
  if (typeof newPassword !== "string" || newPassword.length < minLength || newPassword.length > 200) {
    return { error: `Password baru minimal ${minLength} karakter.` } as const;
  }
  if (newPassword.trim() !== newPassword) return { error: "Password tidak boleh diawali atau diakhiri spasi." } as const;

  // Tandai terpakai lebih dulu (atomik) supaya tautan yang sama tidak bisa dipakai dua kali bersamaan.
  const claimed = await prisma.passwordReset.updateMany({
    where: { id: reset.id, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) return { error: expiredError } as const;

  const passwordHash = await hashPin(newPassword);
  if (target.kind === "employee") {
    await prisma.employee.update({ where: { id: target.id }, data: { passwordHash, pinFailedCount: 0, pinLockedUntil: null } });
  } else if (target.id === 0) {
    await ensureProfile(0);
    await prisma.adminProfile.update({ where: { adminId: 0 }, data: { passwordHash } });
  } else {
    await prisma.adminAccount.update({ where: { id: target.id }, data: { passwordHash } });
  }
  // Tautan lain yang masih aktif untuk akun ini ikut dimatikan.
  await prisma.passwordReset.updateMany({ where: { ...ownerWhere(target), usedAt: null }, data: { usedAt: new Date() } });
  await logActivity({
    category: "auth",
    action: "password_reset",
    actor: { type: target.kind, name: target.name },
    message: "membuat password baru lewat tautan email",
    request,
  });
  return { ok: true, loginId: target.loginId } as const;
}
