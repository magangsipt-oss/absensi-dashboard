import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/attendance-store";
import { logActivity } from "../../../../../lib/activity-log";
import { ensureProfile, photoUrl, withAdminSession } from "../../../../../lib/admin-profile";
import { deleteUploadedFile, readUploadedFile, saveUploadedFile } from "../../../../../lib/upload-storage";

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxPhotoBytes = 5 * 1024 * 1024;

/** Foto profil admin (id = adminId). Hanya untuk admin. */
export async function GET(request: Request) {
  return withAdminSession(async () => {
    const adminId = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(adminId) || adminId < 0) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    const profile = await prisma.adminProfile.findUnique({ where: { adminId }, select: { photoKey: true, photoMime: true } });
    if (!profile?.photoKey || !profile.photoMime) return NextResponse.json({ error: "Foto tidak ada." }, { status: 404 });
    const file = await readUploadedFile(profile.photoKey);
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": profile.photoMime,
        "Content-Length": String(file.length),
        "Cache-Control": "private, max-age=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}

/** Unggah foto profil sendiri. Form: file (JPG/PNG/WEBP, maks 5 MB). */
export async function POST(request: Request) {
  return withAdminSession(async (admin) => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Pilih foto." }, { status: 400 });
    if (!photoTypes.includes(file.type)) return NextResponse.json({ error: "Foto harus JPG, PNG, atau WEBP." }, { status: 400 });
    if (file.size > maxPhotoBytes) return NextResponse.json({ error: "Ukuran foto maksimal 5 MB." }, { status: 400 });

    const previous = await ensureProfile(admin.id);
    const photoKey = await saveUploadedFile(Buffer.from(await file.arrayBuffer()), file.type, "avatars");
    const profile = await prisma.adminProfile
      .update({ where: { adminId: admin.id }, data: { photoKey, photoMime: file.type } })
      .catch(async (error) => {
        await deleteUploadedFile(photoKey);
        throw error;
      });
    if (previous.photoKey) await deleteUploadedFile(previous.photoKey);
    await logActivity({ category: "admin", action: "photo_changed", actor: { type: "admin", name: admin.name }, message: "mengganti foto profil", request });
    return NextResponse.json({ photoUrl: photoUrl(admin.id, profile) });
  });
}

/** Hapus foto profil sendiri. */
export async function DELETE() {
  return withAdminSession(async (admin) => {
    const profile = await prisma.adminProfile.findUnique({ where: { adminId: admin.id }, select: { photoKey: true } });
    if (profile?.photoKey) {
      await prisma.adminProfile.update({ where: { adminId: admin.id }, data: { photoKey: null, photoMime: null } });
      await deleteUploadedFile(profile.photoKey);
    }
    return NextResponse.json({ photoUrl: null });
  });
}
