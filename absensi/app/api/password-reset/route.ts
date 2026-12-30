import { NextResponse } from "next/server";
import { assertProductionDatabaseTarget } from "../../../lib/database-safety";
import { MailNotConfiguredError } from "../../../lib/mailer";
import { requestPasswordReset } from "../../../lib/password-reset";

/** Lupa password: kirim tautan reset ke email. Body: { email }. Jawaban sama walau email tidak terdaftar. */
export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const { email } = await request.json().catch(() => ({}));
    const result = await requestPasswordReset(email, request);
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ ok: true, devLinks: result.devLinks.length ? result.devLinks : undefined });
  } catch (error) {
    if (error instanceof MailNotConfiguredError) {
      return NextResponse.json({ error: "Pengiriman email belum aktif. Minta admin untuk mereset password Anda." }, { status: 503 });
    }
    console.error("Lupa password gagal:", error);
    return NextResponse.json({ error: "Gagal memproses permintaan." }, { status: 500 });
  }
}
