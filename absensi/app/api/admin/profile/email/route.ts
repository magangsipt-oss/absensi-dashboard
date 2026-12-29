import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/attendance-store";
import { ensureProfile, hashEmailToken, isValidEmail, profileView, withAdminSession } from "../../../../../lib/admin-profile";
import { appBaseUrl, MailNotConfiguredError, sendMail } from "../../../../../lib/mailer";

const tokenHours = 24;
const resendSeconds = 60;

/** Kirim tautan verifikasi ke email baru. Body: { email }. Email lama tetap dipakai sampai yang baru terverifikasi. */
export async function POST(request: Request) {
  return withAdminSession(async (admin) => {
    const { email: raw } = await request.json().catch(() => ({}));
    const email = typeof raw === "string" ? raw.trim().toLowerCase() : "";
    if (!isValidEmail(email)) return NextResponse.json({ error: "Alamat email tidak valid." }, { status: 400 });

    const profile = await ensureProfile(admin.id);
    if (profile.email === email && profile.emailVerifiedAt) {
      return NextResponse.json({ error: "Email ini sudah terverifikasi." }, { status: 400 });
    }
    if (profile.emailSentAt && Date.now() - profile.emailSentAt.getTime() < resendSeconds * 1000) {
      return NextResponse.json({ error: `Tunggu ${resendSeconds} detik sebelum mengirim ulang.` }, { status: 429 });
    }

    const token = randomBytes(32).toString("base64url");
    const link = `${appBaseUrl(request)}/verifikasi-email?token=${token}`;
    await prisma.adminProfile.update({
      where: { adminId: admin.id },
      data: {
        pendingEmail: email,
        emailTokenHash: hashEmailToken(token),
        emailTokenExpiresAt: new Date(Date.now() + tokenHours * 3600 * 1000),
        emailSentAt: new Date(),
      },
    });

    try {
      const result = await sendMail({
        to: email,
        subject: "Verifikasi email admin SIPTARA",
        title: `Halo ${admin.name}, verifikasi email Anda`,
        lines: [
          `Email ini didaftarkan sebagai email admin SIPTARA untuk akun "${admin.username}".`,
          `Klik tombol di bawah dalam ${tokenHours} jam untuk memverifikasi. Setelah itu laporan dan info SIPTARA akan dikirim ke email ini.`,
          "Kalau Anda tidak merasa mendaftarkan email ini, abaikan pesan ini.",
        ],
        action: { label: "Verifikasi email", url: link },
      });
      return NextResponse.json({
        profile: await profileView(admin),
        // Mode lokal tanpa SMTP: tampilkan tautan supaya bisa dites.
        devLink: result.delivered ? undefined : link,
      });
    } catch (error) {
      await prisma.adminProfile.update({ where: { adminId: admin.id }, data: { emailSentAt: null } });
      if (error instanceof MailNotConfiguredError) return NextResponse.json({ error: error.message }, { status: 503 });
      console.error("Kirim verifikasi gagal:", error);
      return NextResponse.json({ error: "Email gagal dikirim. Periksa alamatnya atau coba lagi nanti." }, { status: 502 });
    }
  });
}

/** Lepas email (terverifikasi maupun yang menunggu). */
export async function DELETE() {
  return withAdminSession(async (admin) => {
    await ensureProfile(admin.id);
    await prisma.adminProfile.update({
      where: { adminId: admin.id },
      data: { email: null, emailVerifiedAt: null, pendingEmail: null, emailTokenHash: null, emailTokenExpiresAt: null },
    });
    return NextResponse.json({ profile: await profileView(admin) });
  });
}
