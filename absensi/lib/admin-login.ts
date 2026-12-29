import { NextResponse } from "next/server";
import { logActivity } from "./activity-log";
import {
  authenticateAdmin,
  hasRootPasswordOverride,
  normalizeAdminUsername,
  rootAdminUsername,
  startAdminSession,
} from "./admin-session";
import { clearLoginFailures, clientIp, isLoginBlocked, loginLimitMessage, recordLoginFailure } from "./login-limit";

/** Login admin (username + password) dengan batas 5 kali salah per IP per 15 menit. */
export async function loginAdmin(request: Request, username: unknown, password: unknown) {
  const key = `admin:${clientIp(request)}`;
  const attempted = normalizeAdminUsername(username) || rootAdminUsername;
  const logFailure = (message: string) =>
    logActivity({ category: "auth", action: "login_failed", actor: { type: "guest", name: attempted }, message, request });

  if (isLoginBlocked(key)) {
    await logFailure("login admin diblokir sementara: terlalu banyak percobaan");
    return NextResponse.json({ error: loginLimitMessage }, { status: 429 });
  }
  if (attempted === rootAdminUsername && !process.env.ADMIN_PASSWORD && !(await hasRootPasswordOverride())) {
    return NextResponse.json({ error: "Password admin belum diatur di server." }, { status: 503 });
  }
  const admin = await authenticateAdmin(username, password);
  if (!admin) {
    recordLoginFailure(key);
    await logFailure("gagal masuk sebagai admin: password salah");
    return NextResponse.json({ error: "ID atau password admin salah." }, { status: 401 });
  }
  clearLoginFailures(key);
  await startAdminSession(admin);
  await logActivity({
    category: "auth",
    action: "login",
    actor: { type: "admin", name: admin.name },
    message: `masuk sebagai admin (${admin.username})`,
    request,
  });
  return NextResponse.json({ ok: true, role: "admin", name: admin.name });
}
