import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/attendance-store";
import { logActivity } from "../../../../../lib/activity-log";
import { assertProductionDatabaseTarget } from "../../../../../lib/database-safety";
import { getCurrentUser } from "../../../../../lib/employee-session";
import { employeePhotoUrl, withEmployeeSession } from "../../../../../lib/employee-profile";
import { deleteUploadedFile, readUploadedFile, saveUploadedFile } from "../../../../../lib/upload-storage";

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxPhotoBytes = 5 * 1024 * 1024;

/** Foto profil pegawai (?id=employeeId). Bisa dilihat pegawai itu sendiri dan admin. */
export async function GET(request: Request) {
  try {
    await assertProductionDatabaseTarget();
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Silakan masuk dulu." }, { status: 401 });
    const employeeId = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(employeeId) || employeeId < 1) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    if (!user.admin && user.employeeId !== employeeId) return NextResponse.json({ error: "Tidak boleh." }, { status: 403 });
    const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { photoKey: true, photoMime: true } });
    if (!employee?.photoKey || !employee.photoMime) return NextResponse.json({ error: "Foto tidak ada." }, { status: 404 });
    const file = await readUploadedFile(employee.photoKey);
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": employee.photoMime,
        "Content-Length": String(file.length),
        "Cache-Control": "private, max-age=604800",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Employee photo request failed:", error);
    return NextResponse.json({ error: "Gagal memuat foto." }, { status: 500 });
  }
}

/** Unggah foto profil sendiri. Form: file (JPG/PNG/WEBP, maks 5 MB). */
export async function POST(request: Request) {
  return withEmployeeSession(async (employee) => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Pilih foto." }, { status: 400 });
    if (!photoTypes.includes(file.type)) return NextResponse.json({ error: "Foto harus JPG, PNG, atau WEBP." }, { status: 400 });
    if (file.size > maxPhotoBytes) return NextResponse.json({ error: "Ukuran foto maksimal 5 MB." }, { status: 400 });

    const photoKey = await saveUploadedFile(Buffer.from(await file.arrayBuffer()), file.type, "avatars");
    const updated = await prisma.employee
      .update({
        where: { id: employee.id },
        data: { photoKey, photoMime: file.type, photoUpdatedAt: new Date() },
        select: { id: true, photoKey: true, photoUpdatedAt: true },
      })
      .catch(async (error) => {
        await deleteUploadedFile(photoKey);
        throw error;
      });
    if (employee.photoKey) await deleteUploadedFile(employee.photoKey);
    await logActivity({ category: "auth", action: "photo_changed", actor: { type: "employee", name: employee.name }, message: "mengganti foto profil", request });
    return NextResponse.json({ photoUrl: employeePhotoUrl(updated) });
  });
}

/** Hapus foto profil sendiri. */
export async function DELETE() {
  return withEmployeeSession(async (employee) => {
    if (employee.photoKey) {
      await prisma.employee.update({ where: { id: employee.id }, data: { photoKey: null, photoMime: null, photoUpdatedAt: new Date() } });
      await deleteUploadedFile(employee.photoKey);
    }
    return NextResponse.json({ photoUrl: null });
  });
}
