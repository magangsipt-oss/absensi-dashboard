import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { logActivity } from "../../../../lib/activity-log";
import { ensureProfile, profileView, withAdminSession } from "../../../../lib/admin-profile";
import { cleanText } from "../../../../lib/finance";

export async function GET() {
  return withAdminSession(async (admin) => NextResponse.json({ profile: await profileView(admin) }));
}

/** Ubah nama tampilan dan/atau pilihan notifikasi email. Body: { name?, notifyEmail? }. */
export async function PATCH(request: Request) {
  return withAdminSession(async (admin) => {
    const payload = await request.json().catch(() => ({}));
    await ensureProfile(admin.id);
    if ("name" in payload) {
      const name = cleanText(payload.name, 80);
      if (!name) return NextResponse.json({ error: "Nama tidak boleh kosong." }, { status: 400 });
      if (admin.root) await prisma.adminProfile.update({ where: { adminId: 0 }, data: { displayName: name } });
      else await prisma.adminAccount.update({ where: { id: admin.id }, data: { name } });
      if (name !== admin.name) {
        await logActivity({ category: "admin", action: "profile_updated", actor: { type: "admin", name }, message: `mengganti nama dari "${admin.name}"`, request });
      }
    }
    if ("notifyEmail" in payload) {
      await prisma.adminProfile.update({ where: { adminId: admin.id }, data: { notifyEmail: payload.notifyEmail === true } });
    }
    const updated = { ...admin, name: "name" in payload ? cleanText(payload.name, 80) : admin.name };
    return NextResponse.json({ profile: await profileView(updated) });
  });
}
