import { NextResponse } from "next/server";
import { authenticateAdmin, startAdminSession } from "./admin-session";
import { clearLoginFailures, clientIp, isLoginBlocked, loginLimitMessage, recordLoginFailure } from "./login-limit";

/** Login admin (username + password) dengan batas 5 kali salah per IP per 15 menit. */
export async function loginAdmin(request: Request, username: unknown, password: unknown) {
  const key = `admin:${clientIp(request)}`;
  if (isLoginBlocked(key)) return NextResponse.json({ error: loginLimitMessage }, { status: 429 });
  if (!process.env.ADMIN_PASSWORD && (!username || username === "admin")) {
    return NextResponse.json({ error: "Password admin belum diatur di server." }, { status: 503 });
  }
  const admin = await authenticateAdmin(username, password);
  if (!admin) {
    recordLoginFailure(key);
    return NextResponse.json({ error: "ID atau password admin salah." }, { status: 401 });
  }
  clearLoginFailures(key);
  await startAdminSession(admin);
  return NextResponse.json({ ok: true, role: "admin", name: admin.name });
}
