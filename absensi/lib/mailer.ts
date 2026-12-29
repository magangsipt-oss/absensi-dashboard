import nodemailer, { type Transporter } from "nodemailer";

/**
 * Kirim email lewat SMTP. Atur di server:
 *   SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USER, SMTP_PASS, SMTP_FROM
 * Contoh Gmail: SMTP_HOST=smtp.gmail.com SMTP_PORT=465 SMTP_USER=akun@gmail.com SMTP_PASS=<app password>.
 * Kalau SMTP belum diatur di mode pengembangan, email hanya ditulis ke log server.
 */
export class MailNotConfiguredError extends Error {
  constructor() {
    super("Server email (SMTP) belum diatur. Hubungi pengelola server.");
  }
}

export function isMailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

let transporter: Transporter | null = null;

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

export type MailMessage = { to: string; subject: string; title: string; lines: string[]; action?: { label: string; url: string } };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

/** Email sederhana bergaya SIPTARA (HTML + teks biasa). */
function render(message: MailMessage) {
  const text = [message.title, "", ...message.lines, ...(message.action ? ["", `${message.action.label}: ${message.action.url}`] : []), "", "— SIPTARA · Sistem Informasi Pengelolaan Terpadu Administrasi dan Rekap Aktivitas"].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f8fa;font-family:Segoe UI,Arial,sans-serif;color:#0f172a">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden">
<tr><td style="background:linear-gradient(135deg,#059669,#0f766e);padding:22px 28px;color:#ffffff">
<div style="font-size:20px;font-weight:800;letter-spacing:-0.3px">SIPTARA</div><div style="font-size:13px;opacity:.85">Sistem Informasi Pengelolaan Terpadu Administrasi dan Rekap Aktivitas</div></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 14px;font-size:20px;line-height:1.3">${escapeHtml(message.title)}</h1>
${message.lines.map((line) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.6;color:#334155">${escapeHtml(line)}</p>`).join("")}
${message.action ? `<p style="margin:22px 0 6px"><a href="${escapeHtml(message.action.url)}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:12px">${escapeHtml(message.action.label)}</a></p><p style="margin:10px 0 0;font-size:12px;color:#64748b;word-break:break-all">${escapeHtml(message.action.url)}</p>` : ""}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #f1f5f9;font-size:12px;color:#94a3b8">Email otomatis dari SIPTARA. Jangan dibalas.</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}

/** Kirim satu email. Melempar MailNotConfiguredError kalau SMTP belum diatur di produksi. */
export async function sendMail(message: MailMessage) {
  const { text, html } = render(message);
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV === "production") throw new MailNotConfiguredError();
    console.info(`[mail:dev] Kepada: ${message.to}\nSubjek: ${message.subject}\n${text}`);
    return { delivered: false as const };
  }
  await getTransporter().sendMail({ from: process.env.SMTP_FROM, to: message.to, subject: message.subject, text, html });
  return { delivered: true as const };
}

/** Alamat web untuk tautan di email: APP_URL, atau dari header permintaan. */
export function appBaseUrl(request: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}
