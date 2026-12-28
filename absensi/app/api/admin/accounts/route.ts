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
    return NextResponse.json({
      me: { id: me.id, username: me.username, name: me.name, root: me.root },
      accounts: [
        { id: 0, username: rootAdminUsername, name: "Admin", createdBy: "", createdAt: null, root: true },
        ...accounts.map((account) => ({ ...account, root: false })),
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
    return NextResponse.json({ account: { ...account, root: false } });
  });
}

/** Ganti nama dan/atau password admin tambahan. Body: { id, name?, password? }. */
export async function PATCH(request: Request) {
  return withAdmin(async () => {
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
    const updated = await prisma.adminAccount.updateMany({ where: { id }, data });
    if (updated.count === 0) return NextResponse.json({ error: "Admin tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}

/** Hapus admin tambahan (tidak bisa menghapus diri sendiri atau admin utama). */
export async function DELETE(request: Request) {
  return withAdmin(async (me) => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "Admin utama tidak bisa dihapus." }, { status: 400 });
    if (id === me.id) return NextResponse.json({ error: "Tidak bisa menghapus akun sendiri." }, { status: 400 });
    const deleted = await prisma.adminAccount.deleteMany({ where: { id } });
    if (deleted.count === 0) return NextResponse.json({ error: "Admin tidak ditemukan." }, { status: 404 });
    return NextResponse.json({ ok: true });
  });
}
