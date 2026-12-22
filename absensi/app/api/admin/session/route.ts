import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  AuthConfigurationError,
  adminSessionCookie,
  adminSessionSeconds,
  createAdminToken,
  isValidAdminToken,
  sessionCookieOptions,
  verifyAdminPassword,
} from "../../../../lib/auth";

// Batas salah password per alamat IP (di memori proses).
const failedAttempts = new Map<string, { count: number; resetAt: number }>();
const maxFailures = 5;
const failureWindowMs = 15 * 60 * 1000;

function clientIp(request: Request) {
  return request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

export async function GET() {
  const store = await cookies();
  return NextResponse.json({ admin: isValidAdminToken(store.get(adminSessionCookie)?.value) });
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  const now = Date.now();
  const record = failedAttempts.get(ip);
  if (record && record.resetAt > now && record.count >= maxFailures) {
    return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi 15 menit lagi." }, { status: 429 });
  }

  const { password } = await request.json().catch(() => ({}));
  if (!process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: "Password admin belum diatur di server." }, { status: 503 });
  }
  if (!verifyAdminPassword(password)) {
    const next = record && record.resetAt > now ? record : { count: 0, resetAt: now + failureWindowMs };
    next.count += 1;
    failedAttempts.set(ip, next);
    return NextResponse.json({ error: "Password admin salah." }, { status: 401 });
  }

  try {
    failedAttempts.delete(ip);
    const store = await cookies();
    store.set(adminSessionCookie, createAdminToken(), { ...sessionCookieOptions, maxAge: adminSessionSeconds });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}

export async function DELETE() {
  const store = await cookies();
  store.delete(adminSessionCookie);
  return NextResponse.json({ ok: true });
}
