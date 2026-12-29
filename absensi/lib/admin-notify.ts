import { prisma } from "./attendance-store";
import { sendMail, type MailMessage } from "./mailer";

/**
 * Kirim info ke semua admin yang emailnya sudah terverifikasi dan notifikasinya aktif.
 * Tidak pernah melempar error: kegagalan kirim hanya dicatat di log server.
 */
export async function notifyAdmins(message: Omit<MailMessage, "to">) {
  try {
    const profiles = await prisma.adminProfile.findMany({
      where: { notifyEmail: true, emailVerifiedAt: { not: null }, email: { not: null } },
      select: { email: true },
    });
    const recipients = [...new Set(profiles.map((profile) => profile.email!.toLowerCase()))];
    await Promise.all(
      recipients.map((to) =>
        sendMail({ ...message, to }).catch((error) => console.error(`Notifikasi ke ${to} gagal:`, error))
      )
    );
  } catch (error) {
    console.error("Notifikasi admin gagal:", error);
  }
}
