import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { parseId, withFinanceUser } from "../../../../lib/finance";
import { actorOf, logActivity } from "../../../../lib/activity-log";
import {
  deleteUploadedFile,
  isAllowedUploadType,
  maxUploadBytes,
  readUploadedFile,
  saveUploadedFile,
} from "../../../../lib/upload-storage";

/** Menampilkan file nota (hanya untuk yang sudah masuk). */
export async function GET(request: Request) {
  return withFinanceUser(async () => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    const receipt = await prisma.financeReceipt.findUnique({ where: { id } });
    if (!receipt) return NextResponse.json({ error: "Nota tidak ditemukan." }, { status: 404 });
    const file = await readUploadedFile(receipt.storageKey);
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": receipt.mimeType,
        "Content-Length": String(file.length),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(receipt.fileName)}`,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}

/** Unggah satu file nota ke baris pengeluaran. Form: expenseId, file. */
export async function POST(request: Request) {
  return withFinanceUser(async (user) => {
    const form = await request.formData().catch(() => null);
    const expenseId = parseId(form?.get("expenseId"));
    const file = form?.get("file");
    if (!expenseId || !(file instanceof File)) {
      return NextResponse.json({ error: "Pilih file nota." }, { status: 400 });
    }
    if (!isAllowedUploadType(file.type)) {
      return NextResponse.json({ error: "Format harus JPG, PNG, WEBP, HEIC, atau PDF." }, { status: 400 });
    }
    if (file.size === 0 || file.size > maxUploadBytes) {
      return NextResponse.json({ error: "Ukuran file maksimal 10 MB." }, { status: 400 });
    }
    const expense = await prisma.financeExpense.findUnique({
      where: { id: expenseId },
      select: { id: true, description: true, project: { select: { name: true } } },
    });
    if (!expense) return NextResponse.json({ error: "Baris pengeluaran tidak ditemukan." }, { status: 404 });

    const storageKey = await saveUploadedFile(Buffer.from(await file.arrayBuffer()), file.type, "receipts");
    try {
      const receipt = await prisma.financeReceipt.create({
        data: {
          expenseId,
          fileName: (file.name || "nota").slice(0, 200),
          mimeType: file.type,
          size: file.size,
          storageKey,
          uploadedBy: user.name,
        },
        select: { id: true, fileName: true, mimeType: true, size: true },
      });
      await logActivity({
        category: "finance",
        action: "receipt_uploaded",
        actor: actorOf(user),
        message: `mengunggah nota "${receipt.fileName}" untuk "${expense.description || "tanpa keterangan"}" di ${expense.project.name}`,
        request,
      });
      return NextResponse.json({ receipt });
    } catch (error) {
      await deleteUploadedFile(storageKey);
      throw error;
    }
  });
}

export async function DELETE(request: Request) {
  return withFinanceUser(async (user) => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    const receipt = await prisma.financeReceipt.findUnique({
      where: { id },
      select: { storageKey: true, fileName: true, expense: { select: { description: true, project: { select: { name: true } } } } },
    });
    if (!receipt) return NextResponse.json({ error: "Nota tidak ditemukan." }, { status: 404 });
    await prisma.financeReceipt.delete({ where: { id } });
    await deleteUploadedFile(receipt.storageKey);
    await logActivity({
      category: "finance",
      action: "receipt_deleted",
      actor: actorOf(user),
      message: `menghapus nota "${receipt.fileName}" dari "${receipt.expense.description || "tanpa keterangan"}" di ${receipt.expense.project.name}`,
      request,
    });
    return NextResponse.json({ ok: true });
  });
}
