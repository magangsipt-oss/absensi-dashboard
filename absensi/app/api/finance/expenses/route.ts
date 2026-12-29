import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { deleteUploadedFile } from "../../../../lib/upload-storage";
import { actorOf, logActivity } from "../../../../lib/activity-log";
import {
  cleanText,
  isValidDateKey,
  expenseAmount,
  maxExpenseAmount,
  parseAmount,
  parseId,
  parseQuantity,
  toDateKey,
  withFinanceUser,
} from "../../../../lib/finance";

const expenseInclude = {
  receipts: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, fileName: true, mimeType: true, size: true },
  },
};

type ExpenseWithReceipts = Awaited<ReturnType<typeof prisma.financeExpense.findFirstOrThrow<{ include: typeof expenseInclude }>>>;

function serialize(expense: ExpenseWithReceipts) {
  return {
    id: expense.id,
    projectId: expense.projectId,
    date: toDateKey(expense.date),
    description: expense.description,
    category: expense.category,
    quantity: expense.quantity,
    unitPrice: expense.unitPrice,
    amount: expense.amount,
    note: expense.note,
    createdBy: expense.createdBy,
    receipts: expense.receipts,
  };
}

/**
 * Field yang boleh diubah dari tabel. Mengembalikan pesan error kalau ada isian tidak valid.
 * Jumlah tidak diisi langsung: dihitung dari quantity × harga satuan (lihat withAmount).
 */
function readFields(payload: Record<string, unknown>) {
  const data: { date?: Date; description?: string; category?: string; quantity?: number; unitPrice?: number; note?: string } = {};
  if ("date" in payload) {
    if (!isValidDateKey(payload.date)) return { error: "Tanggal tidak valid." };
    data.date = new Date(`${payload.date}T00:00:00Z`);
  }
  if ("quantity" in payload) {
    const quantity = parseQuantity(payload.quantity);
    if (quantity === null) return { error: "Qty harus angka lebih dari 0." };
    data.quantity = quantity;
  }
  if ("unitPrice" in payload) {
    const unitPrice = parseAmount(payload.unitPrice);
    if (unitPrice === null) return { error: "Harga satuan harus angka rupiah 0 sampai 2 miliar." };
    data.unitPrice = unitPrice;
  } else if ("amount" in payload && !("quantity" in payload)) {
    // Tab lama yang masih mengirim "amount": anggap 1 × jumlah.
    const amount = parseAmount(payload.amount);
    if (amount === null) return { error: "Jumlah harus angka rupiah 0 sampai 2 miliar." };
    data.quantity = 1;
    data.unitPrice = amount;
  }
  if ("description" in payload) data.description = cleanText(payload.description, 300);
  if ("category" in payload) data.category = cleanText(payload.category, 60);
  if ("note" in payload) data.note = cleanText(payload.note, 300);
  return { data };
}

export async function GET(request: Request) {
  return withFinanceUser(async () => {
    const projectId = parseId(new URL(request.url).searchParams.get("projectId"));
    if (!projectId) return NextResponse.json({ error: "projectId tidak valid." }, { status: 400 });
    const expenses = await prisma.financeExpense.findMany({
      where: { projectId },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      include: expenseInclude,
    });
    return NextResponse.json({ expenses: expenses.map(serialize) });
  });
}

export async function POST(request: Request) {
  return withFinanceUser(async (user) => {
    const payload = await request.json().catch(() => ({}));
    const projectId = parseId(payload.projectId);
    if (!projectId) return NextResponse.json({ error: "projectId tidak valid." }, { status: 400 });
    const project = await prisma.financeProject.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) return NextResponse.json({ error: "Project tidak ditemukan." }, { status: 404 });

    const fields = readFields({ date: toDateKey(new Date()), ...payload });
    if ("error" in fields) return NextResponse.json({ error: fields.error }, { status: 400 });
    const priced = withAmount(fields.data, { quantity: 1, unitPrice: 0 });
    if ("error" in priced) return NextResponse.json({ error: priced.error }, { status: 400 });
    const expense = await prisma.financeExpense.create({
      data: { projectId, date: fields.data.date!, ...priced.data, createdBy: user.name },
      include: expenseInclude,
    });
    return NextResponse.json({ expense: serialize(expense) });
  });
}

export async function PATCH(request: Request) {
  return withFinanceUser(async () => {
    const payload = await request.json().catch(() => ({}));
    const id = parseId(payload.id);
    if (!id) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    const fields = readFields(payload);
    if ("error" in fields) return NextResponse.json({ error: fields.error }, { status: 400 });

    const current = await prisma.financeExpense.findUnique({ where: { id }, select: { quantity: true, unitPrice: true } });
    if (!current) return NextResponse.json({ error: "Baris tidak ditemukan." }, { status: 404 });
    const priced = withAmount(fields.data, current);
    if ("error" in priced) return NextResponse.json({ error: priced.error }, { status: 400 });

    const updated = await prisma.financeExpense.updateMany({ where: { id }, data: priced.data });
    if (updated.count === 0) return NextResponse.json({ error: "Baris tidak ditemukan." }, { status: 404 });
    const expense = await prisma.financeExpense.findUniqueOrThrow({ where: { id }, include: expenseInclude });
    return NextResponse.json({ expense: serialize(expense) });
  });
}

export async function DELETE(request: Request) {
  return withFinanceUser(async (user) => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    const expense = await prisma.financeExpense.findUnique({
      where: { id },
      select: { description: true, amount: true, project: { select: { name: true } } },
    });
    const receipts = await prisma.financeReceipt.findMany({ where: { expenseId: id }, select: { storageKey: true } });
    const deleted = await prisma.financeExpense.deleteMany({ where: { id } });
    if (deleted.count === 0) return NextResponse.json({ error: "Baris tidak ditemukan." }, { status: 404 });
    await Promise.all(receipts.map((receipt) => deleteUploadedFile(receipt.storageKey)));
    if (expense) {
      await logActivity({
        category: "finance",
        action: "expense_deleted",
        actor: actorOf(user),
        message: `menghapus pengeluaran "${expense.description || "tanpa keterangan"}" Rp ${expense.amount.toLocaleString("id-ID")} di ${expense.project.name}`,
        request,
      });
    }
    return NextResponse.json({ ok: true });
  });
}

/** Tambahkan amount = quantity × harga satuan. Error kalau hasilnya melebihi batas. */
function withAmount<T extends { quantity?: number; unitPrice?: number }>(data: T, current: { quantity: number; unitPrice: number }) {
  const amount = expenseAmount(data.quantity ?? current.quantity, data.unitPrice ?? current.unitPrice);
  if (amount > maxExpenseAmount) return { error: "Jumlah (qty × harga satuan) maksimal Rp 2 miliar per baris." } as const;
  return { data: { ...data, amount } } as const;
}
