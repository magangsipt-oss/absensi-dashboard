import { NextResponse } from "next/server";
import { prisma } from "../../../../../../lib/attendance-store";
import { withAdminSession } from "../../../../../../lib/admin-profile";
import { appBaseUrl, MailNotConfiguredError, sendMail } from "../../../../../../lib/mailer";

/** Kirim email tes ke email terverifikasi milik admin ini. */
export async function POST(request: Request) {
  return withAdminSession(async (admin) => {
    const profile = await prisma.adminProfile.findUnique({ where: { adminId: admin.id } });
    if (!profile?.email || !profile.emailVerifiedAt) {
      return NextResponse.json({ error: "Verifikasi email dulu." }, { status: 400 });
    }
    try {
      const result = await sendMail({
        to: profile.email,
        subject: "Email tes SIPTARA",
        title: "Email tes berhasil",
        lines: [`Halo ${admin.name}, email ini membuktikan notifikasi SIPTARA sudah sampai ke kotak masuk Anda.`],
        action: { label: "Buka SIPTARA", url: `${appBaseUrl(request)}/beranda` },
      });
      return NextResponse.json({ ok: true, delivered: result.delivered });
    } catch (error) {
      if (error instanceof MailNotConfiguredError) return NextResponse.json({ error: error.message }, { status: 503 });
      console.error("Email tes gagal:", error);
      return NextResponse.json({ error: "Email gagal dikirim." }, { status: 502 });
    }
  });
}
