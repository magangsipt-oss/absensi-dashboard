import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { parseId, withSignedInUser } from "../../../../lib/finance";
import { readUploadedFile } from "../../../../lib/upload-storage";

/** Menampilkan lampiran pengajuan. Hanya admin atau pegawai pemilik pengajuan. */
export async function GET(request: Request) {
  return withSignedInUser(
    async (user) => {
      const id = parseId(new URL(request.url).searchParams.get("id"));
      if (!id) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
      const row = await prisma.leaveRequest.findFirst({
        where: user.admin ? { id } : { id, employeeId: user.employeeId! },
        select: { attachmentKey: true, attachmentName: true, attachmentMime: true },
      });
      if (!row?.attachmentKey || !row.attachmentMime) {
        return NextResponse.json({ error: "Lampiran tidak ditemukan." }, { status: 404 });
      }
      const file = await readUploadedFile(row.attachmentKey);
      return new Response(new Uint8Array(file), {
        headers: {
          "Content-Type": row.attachmentMime,
          "Content-Length": String(file.length),
          "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(row.attachmentName ?? "lampiran")}`,
          "Cache-Control": "private, max-age=86400",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
    "Gagal membuka lampiran.",
    "Leave attachment"
  );
}
