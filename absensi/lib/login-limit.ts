// Batas salah password per kunci (mis. alamat IP), disimpan di memori proses.
const failedAttempts = new Map<string, { count: number; resetAt: number }>();
const maxFailures = 5;
const failureWindowMs = 15 * 60 * 1000;

export const loginLimitMessage = "Terlalu banyak percobaan. Coba lagi 15 menit lagi.";

export function clientIp(request: Request) {
  return request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
}

export function isLoginBlocked(key: string) {
  const record = failedAttempts.get(key);
  return Boolean(record && record.resetAt > Date.now() && record.count >= maxFailures);
}

export function recordLoginFailure(key: string) {
  const now = Date.now();
  const record = failedAttempts.get(key);
  const next = record && record.resetAt > now ? record : { count: 0, resetAt: now + failureWindowMs };
  next.count += 1;
  failedAttempts.set(key, next);
}

export function clearLoginFailures(key: string) {
  failedAttempts.delete(key);
}
