import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { deleteUploadedFile } from "../../../../lib/upload-storage";
import { actorOf, logActivity } from "../../../../lib/activity-log";
import { cleanText, isValidDateKey, parseExpenseItems, parseId, toDateKey, withFinanceUser } from "../../../../lib/finance";

/** Satu baris = satu nota, berisi beberapa barang. */
const expenseInclude = {
  receipts: {
    orderBy: { createdAt: "asc" as const },
    select: { id: true, fileName: true, mimeType: true, size: true },
  },
  items: {
    orderBy: [{ position: "asc" as const }, { id: "asc" as const }],
    select: { id: true, name: true, quantity: true, unitPrice: true, amount: true },
  },
};

type ExpenseWithDetails = Awaited<ReturnType<typeof prisma.financeExpense.findFirstOrThrow<{ include: typeof expenseInclude }>>>;

function serialize(expense: ExpenseWithDetails) {
  return {
    id: expense.id,
    projectId: expense.projectId,
    date: toDateKey(expense.date),
    description: expense.description,
    category: expense.category,
    amount: expense.amount,
    note: expense.note,
    createdBy: expense.createdBy,
    items: expense.items,
    receipts: expense.receipts,
  };
}

/** Field nota yang boleh diubah. Mengembalikan pesan error kalau ada isian tidak valid. */
function readFields(payload: Record<string, unknown>) {
  const data: { date?: Date; description?: string; category?: string; note?: string } = {};
  if ("date" in payload) {
    if (!isValidDateKey(payload.date)) return { error: "Tanggal tidak valid." };
    data.date = new Date(`${payload.date}T00:00:00Z`);
  }
  if ("description" in payload) data.description = cleanText(payload.description, 300);
  if ("category" in payload) data.category = cleanText(payload.category, 60);
  if ("note" in payload) data.note = cleanText(payload.note, 300);
  return { data };
}

const itemRows = (items: { name: string; quantity: number; unitPrice: number; amount: number }[]) =>
  items.map((item, position) => ({ ...item, position }));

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

/** Nota baru. Body: { projectId, date, description?, category?, note?, items: [{ name, quantity, unitPrice }] } */
export async function POST(request: Request) {
  return withFinanceUser(async (user) => {
    const payload = await request.json().catch(() => ({}));
    const projectId = parseId(payload.projectId);
    if (!projectId) return NextResponse.json({ error: "projectId tidak valid." }, { status: 400 });
    const project = await prisma.financeProject.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) return NextResponse.json({ error: "Project tidak ditemukan." }, { status: 404 });

    const fields = readFields({ date: toDateKey(new Date()), ...payload });
    if ("error" in fields) return NextResponse.json({ error: fields.error }, { status: 400 });
    const parsed = parseExpenseItems(payload.items);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const expense = await prisma.financeExpense.create({
      data: {
        projectId,
        date: fields.data.date!,
        description: fields.data.description ?? "",
        category: fields.data.category ?? "",
        note: fields.data.note ?? "",
        quantity: 1,
        unitPrice: parsed.total,
        amount: parsed.total,
        createdBy: user.name,
        items: { create: itemRows(parsed.items) },
      },
      include: expenseInclude,
    });
    return NextResponse.json({ expense: serialize(expense) });
  });
}

/** Ubah nota. Body: { id, date?, description?, category?, note?, items? }. Kalau items dikirim, semua barang diganti. */
export async function PATCH(request: Request) {
  return withFinanceUser(async () => {
    const payload = await request.json().catch(() => ({}));
    const id = parseId(payload.id);
    if (!id) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    const fields = readFields(payload);
    if ("error" in fields) return NextResponse.json({ error: fields.error }, { status: 400 });
    const parsed = "items" in payload ? parseExpenseItems(payload.items) : null;
    if (parsed && "error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const exists = await prisma.financeExpense.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return NextResponse.json({ error: "Nota tidak ditemukan." }, { status: 404 });

    const expense = await prisma.$transaction(async (tx) => {
      if (parsed) {
        await tx.financeExpenseItem.deleteMany({ where: { expenseId: id } });
        await tx.financeExpenseItem.createMany({ data: itemRows(parsed.items).map((item) => ({ ...item, expenseId: id })) });
      }
      return tx.financeExpense.update({
        where: { id },
        data: { ...fields.data, ...(parsed ? { quantity: 1, unitPrice: parsed.total, amount: parsed.total } : {}) },
        include: expenseInclude,
      });
    });
    return NextResponse.json({ expense: serialize(expense) });
  });
}

export async function DELETE(request: Request) {
  return withFinanceUser(async (user) => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return NextResponse.json({ error: "id tidak valid." }, { status: 400 });
    const expense = await prisma.financeExpense.findUnique({
      where: { id },
      select: { description: true, amount: true, project: { select: { name: true } }, items: { select: { name: true }, take: 3 } },
    });
    const receipts = await prisma.financeReceipt.findMany({ where: { expenseId: id }, select: { storageKey: true } });
    const deleted = await prisma.financeExpense.deleteMany({ where: { id } });
    if (deleted.count === 0) return NextResponse.json({ error: "Nota tidak ditemukan." }, { status: 404 });
    await Promise.all(receipts.map((receipt) => deleteUploadedFile(receipt.storageKey)));
    if (expense) {
      const label = expense.description || expense.items.map((item) => item.name).join(", ") || "tanpa keterangan";
      await logActivity({
        category: "finance",
        action: "expense_deleted",
        actor: actorOf(user),
        message: `menghapus nota "${label}" Rp ${expense.amount.toLocaleString("id-ID")} di ${expense.project.name}`,
        request,
      });
    }
    return NextResponse.json({ ok: true });
  });
}
