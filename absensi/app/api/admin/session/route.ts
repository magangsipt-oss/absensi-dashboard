import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AuthConfigurationError, adminSessionCookie } from "../../../../lib/auth";
import { loginAdmin } from "../../../../lib/admin-login";
import { logActivity } from "../../../../lib/activity-log";
import { getSessionAdmin } from "../../../../lib/admin-session";
import { photoUrl } from "../../../../lib/admin-profile";
import { prisma } from "../../../../lib/attendance-store";
import { assertProductionDatabaseTarget } from "../../../../lib/database-safety";

export async function GET() {
  await assertProductionDatabaseTarget();
  const admin = await getSessionAdmin();
  if (!admin) return NextResponse.json({ admin: false });
  const profile = await prisma.adminProfile.findUnique({ where: { adminId: admin.id }, select: { photoKey: true, updatedAt: true } });
  return NextResponse.json({ admin: true, name: admin.name, username: admin.username, root: admin.root, photoUrl: photoUrl(admin.id, profile) });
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
