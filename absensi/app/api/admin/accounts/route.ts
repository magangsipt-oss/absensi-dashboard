import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { hashPin } from "../../../../lib/auth";
import {
  getSessionAdmin,
  isValidAdminUsername,
  minAdminPasswordLength,
  normalizeAdminUsername,
  rootAdminUsername,
  type SessionAdmin,
} from "../../../../lib/admin-session";
import { assertProductionDatabaseTarget } from "../../../../lib/database-safety";
import { cleanText, parseId } from "../../../../lib/finance";
import { logActivity } from "../../../../lib/activity-log";
import { photoUrl } from "../../../../lib/admin-profile";
import { deleteUploadedFile } from "../../../../lib/upload-storage";

const adminActor = (admin: SessionAdmin) => ({ type: "admin" as const, name: admin.name });

const accountSelect = { id: true, username: true, name: true, createdBy: true, createdAt: true } as const;

async function withAdmin(handler: (admin: SessionAdmin) => Promise<Response>) {
  try {
    await assertProductionDatabaseTarget();
    const admin = await getSessionAdmin();
    if (!admin) return NextResponse.json({ error: "Hanya admin." }, { status: 401 });
    return await handler(admin);
  } catch (error) {
    console.error("Admin account request failed:", error);
    return NextResponse.json({ error: "Gagal memproses akun admin." }, { status: 500 });
  }
}

function passwordError(password: unknown) {
  return typeof password === "string" && password.length >= minAdminPasswordLength && password.length <= 200
    ? null
    : `Password minimal ${minAdminPasswordLength} karakter.`;
}

/** Daftar admin: admin utama + akun tambahan. */
export async function GET() {
  return withAdmin(async (me) => {
    const accounts = await prisma.adminAccount.findMany({ orderBy: { createdAt: "asc" }, select: accountSelect });
    const profiles = await prisma.adminProfile.findMany({ select: { adminId: true, photoKey: true, updatedAt: true, email: true, emailVerifiedAt: true, displayName: true } });
    const profileOf = (id: number) => profiles.find((profile) => profile.adminId === id);
    const extra = (id: number) => ({ photoUrl: photoUrl(id, profileOf(id)), emailVerified: Boolean(profileOf(id)?.emailVerifiedAt) });
    return NextResponse.json({
      me: { id: me.id, username: me.username, name: me.name, root: me.root },
      accounts: [
        { id: 0, username: rootAdminUsername, name: profileOf(0)?.displayName || "Admin", createdBy: "", createdAt: null, root: true, ...extra(0) },
        ...accounts.map((account) => ({ ...account, root: false, ...extra(account.id) })),
      ],
    });
  });
}

/** Tambah admin. Body: { username, name, password }. */
export async function POST(request: Request) {
  return withAdmin(async (me) => {
    const payload = await request.json().catch(() => ({}));
    const username = normalizeAdminUsername(payload.username);
    const name = cleanText(payload.name, 80);
    if (!isValidAdminUsername(username)) {
      return NextResponse.json(
        { error: "Username 3–40 karakter: huruf kecil, angka, titik, _ atau -. Tidak boleh \"admin\"." },
        { status: 400 }
      );
    }
    if (!name) return NextResponse.json({ error: "Isi nama admin." }, { status: 400 });
    const invalidPassword = passwordError(payload.password);
    if (invalidPassword) return NextResponse.json({ error: invalidPassword }, { status: 400 });
    if (await prisma.adminAccount.findUnique({ where: { username }, select: { id: true } })) {
      return NextResponse.json({ error: "Username sudah dipakai." }, { status: 409 });
    }
    const account = await prisma.adminAccount.create({
      data: { username, name, passwordHash: await hashPin(payload.password), createdBy: me.name },
      select: accountSelect,
    });
    await logActivity({
      category: "admin",
      action: "admin_created",
      actor: adminActor(me),
      message: `menambah admin ${account.name} (${account.username})`,
      request,
    });
    return NextResponse.json({ account: { ...account, root: false } });
  });
}

/** Ganti nama dan/atau password admin tambahan. Body: { id, name?, password? }. */
export async function PATCH(request: Request) {
  return withAdmin(async (me) => {
    const payload = await request.json().catch(() => ({}));
    const id = parseId(payload.id);
    if (!id) return NextResponse.json({ error: "Admin utama diatur di server, bukan dari web." }, { status: 400 });
    const data: { name?: string; passwordHash?: string } = {};
    if ("name" in payload) {
      data.name = cleanText(payload.name, 80);
      if (!data.name) return NextResponse.json({ error: "Isi nama admin." }, { status: 400 });
    }
    if ("password" in payload) {
      const invalidPassword = passwordError(payload.password);
      if (invalidPassword) return NextResponse.json({ error: invalidPassword }, { status: 400 });
      data.passwordHash = await hashPin(payload.password);
    }
    const before = await prisma.adminAccount.findUnique({ where: { id }, select: { name: true, username: true } });
    if (!before) return NextResponse.json({ error: "Admin tidak ditemukan." }, { status: 404 });
    await prisma.adminAccount.update({ where: { id }, data });
    const changes = [data.passwordHash && "password", data.name && data.name !== before.name && "nama"].filter(Boolean);
    if (changes.length > 0) {
      await logActivity({
        category: "admin",
        action: "admin_updated",
        actor: adminActor(me),
        message: `mengganti ${changes.join(" dan ")} admin ${before.name} (${before.username})`,
        request,
      });
    }
    return NextResponse.json({ ok: true });
  });
}

/** Hapus admin tambahan (tidak bisa menghapus diri sendiri atau admin utama). */
export async function DELETE(request: Request) {
  return withAdmin(async (me) => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "Admin utama tidak bisa dihapus." }, { status: 400 });
    if (id === me.id) return NextResponse.json({ error: "Tidak bisa menghapus akun sendiri." }, { status: 400 });
    const target = await prisma.adminAccount.findUnique({ where: { id }, select: { name: true, username: true } });
    if (!target) return NextResponse.json({ error: "Admin tidak ditemukan." }, { status: 404 });
    await prisma.adminAccount.delete({ where: { id } });
    const profile = await prisma.adminProfile.findUnique({ where: { adminId: id }, select: { photoKey: true } });
    if (profile) {
      await prisma.adminProfile.delete({ where: { adminId: id } });
      if (profile.photoKey) await deleteUploadedFile(profile.photoKey);
    }
    await logActivity({
      category: "admin",
      action: "admin_deleted",
      actor: adminActor(me),
      message: `menghapus admin ${target.name} (${target.username})`,
      request,
    });
    return NextResponse.json({ ok: true });
  });
}
