import { NextResponse } from "next/server";
import { assertProductionDatabaseTarget } from "../../../../lib/database-safety";
import { completePasswordReset, describeReset } from "../../../../lib/password-reset";

const expired = "Tautan sudah kedaluwarsa atau sudah dipakai. Minta tautan baru dari halaman lupa password.";

/** Cek tautan reset (?token=). */
export async function GET(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const info = await describeReset(new URL(request.url).searchParams.get("token"));
    return info ? NextResponse.json(info) : NextResponse.json({ error: expired }, { status: 400 });
  } catch (error) {
    console.error("Cek tautan reset gagal:", error);
    return NextResponse.json({ error: "Gagal memeriksa tautan." }, { status: 500 });
  }
}

/** Pasang password baru. Body: { token, newPassword }. */
export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const { token, newPassword } = await request.json().catch(() => ({}));
    const result = await completePasswordReset(token, newPassword, request);
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Reset password gagal:", error);
    return NextResponse.json({ error: "Gagal menyimpan password baru." }, { status: 500 });
  }
}
