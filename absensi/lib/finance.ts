import { NextResponse } from "next/server";
import { assertProductionDatabaseTarget } from "./database-safety";
import { getCurrentUser, type CurrentUser } from "./employee-session";

export const expenseCategories = ["Material", "Sewa alat", "Transport", "BBM", "Konsumsi", "Upah", "Lain-lain"];

/** Jalankan handler hanya untuk pengguna yang sudah masuk (admin atau pegawai). */
export async function withSignedInUser(
  handler: (user: CurrentUser) => Promise<Response>,
  failMessage: string,
  logLabel: string
) {
  try {
    await assertProductionDatabaseTarget();
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Silakan masuk dulu." }, { status: 401 });
    return await handler(user);
  } catch (error) {
    console.error(`${logLabel} request failed:`, error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : failMessage },
      { status: 500 }
    );
  }
}

export function withFinanceUser(handler: (user: CurrentUser) => Promise<Response>) {
  return withSignedInUser(handler, "Gagal memproses data keuangan.", "Finance");
}

export function parseId(value: unknown) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function isValidDateKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function toDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

/** Rupiah bulat, 0 sampai 2.000.000.000 per baris. */
export function parseAmount(value: unknown) {
  const amount = typeof value === "number" ? value : Number(String(value ?? "").replace(/\D/g, ""));
  return Number.isInteger(amount) && amount >= 0 && amount <= 2_000_000_000 ? amount : null;
}

export function cleanText(value: unknown, maxLength: number) {
  return String(value ?? "").trim().slice(0, maxLength);
}
