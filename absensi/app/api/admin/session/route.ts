import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AuthConfigurationError, adminSessionCookie } from "../../../../lib/auth";
import { loginAdmin } from "../../../../lib/admin-login";
import { logActivity } from "../../../../lib/activity-log";
import { getSessionAdmin } from "../../../../lib/admin-session";
import { assertProductionDatabaseTarget } from "../../../../lib/database-safety";

export async function GET() {
  await assertProductionDatabaseTarget();
  const admin = await getSessionAdmin();
  return NextResponse.json(
    admin ? { admin: true, name: admin.name, username: admin.username, root: admin.root } : { admin: false }
  );
}

/** Body: { username?, password }. Tanpa username = admin utama. */
export async function POST(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const { username, password } = await request.json().catch(() => ({}));
    return await loginAdmin(request, username, password);
  } catch (error) {
    if (error instanceof AuthConfigurationError) {
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    throw error;
  }
}

export async function DELETE(request: Request) {
  const admin = await getSessionAdmin();
  const store = await cookies();
  store.delete(adminSessionCookie);
  if (admin) {
    await logActivity({ category: "auth", action: "logout", actor: { type: "admin", name: admin.name }, message: "keluar", request });
  }
  return NextResponse.json({ ok: true });
}
