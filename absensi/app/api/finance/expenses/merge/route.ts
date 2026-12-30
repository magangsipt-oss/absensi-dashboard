import { NextResponse } from "next/server";
import { prisma } from "../../../../../lib/attendance-store";
import { actorOf, logActivity } from "../../../../../lib/activity-log";
import { maxExpenseAmount, maxItemsPerReceipt, parseId, toDateKey, withFinanceUser } from "../../../../../lib/finance";

/**
 * Gabungkan beberapa nota jadi satu. Body: { ids: number[] } (minimal 2, project sama).
 * Barang dan foto nota dipindah ke nota paling awal; nota lain dihapus.
 */
export async function POST(request: Request) {
  return withFinanceUser(async (user) => {
    const payload = await request.json().catch(() => ({}));
    const ids = Array.isArray(payload.ids) ? [...new Set(payload.ids.map(parseId))].filter((id): id is number => id !== null) : [];
    if (ids.length < 2) return NextResponse.json({ error: "Pilih minimal 2 nota untuk digabung." }, { status: 400 });
    if (ids.length > 50) return NextResponse.json({ error: "Maksimal 50 nota sekali gabung." }, { status: 400 });

    const expenses = await prisma.financeExpense.findMany({
      where: { id: { in: ids } },
      orderBy: [{ date: "asc" }, { id: "asc" }],
      include: { items: { orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } }, project: { select: { name: true } } },
    });
    if (expenses.length !== ids.length) return NextResponse.json({ error: "Ada nota yang tidak ditemukan." }, { status: 404 });
    if (new Set(expenses.map((expense) => expense.projectId)).size > 1) {
      return NextResponse.json({ error: "Nota harus dari project yang sama." }, { status: 400 });
    }
    const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
    if (total > maxExpenseAmount) return NextResponse.json({ error: "Total gabungan melebihi Rp 2 miliar." }, { status: 400 });
    const itemCount = expenses.reduce((sum, expense) => sum + expense.items.length, 0);
    if (itemCount > maxItemsPerReceipt) {
      return NextResponse.json({ error: `Gabungan berisi ${itemCount} barang; maksimal ${maxItemsPerReceipt} per nota.` }, { status: 400 });
    }

    const [target, ...others] = expenses;
    const unique = (values: string[]) => [...new Set(values.map((value) => value.trim()).filter(Boolean))];
    const otherIds = others.map((expense) => expense.id);

    await prisma.$transaction(async (tx) => {
      let position = 0;
      for (const expense of expenses) {
        for (const item of expense.items) {
          await tx.financeExpenseItem.update({ where: { id: item.id }, data: { expenseId: target.id, position: position++ } });
        }
      }
      await tx.financeReceipt.updateMany({ where: { expenseId: { in: otherIds } }, data: { expenseId: target.id } });
      await tx.financeExpense.update({
        where: { id: target.id },
        data: {
          description: unique(expenses.map((expense) => expense.description)).join(" · ").slice(0, 300),
          category: target.category || unique(expenses.map((expense) => expense.category))[0] || "",
          note: unique(expenses.map((expense) => expense.note)).join(" · ").slice(0, 300),
          quantity: 1,
          unitPrice: total,
          amount: total,
        },
      });
      await tx.financeExpense.deleteMany({ where: { id: { in: otherIds } } });
    });

    await logActivity({
      category: "finance",
      action: "expenses_merged",
      actor: actorOf(user),
      message: `menggabungkan ${expenses.length} nota (${itemCount} barang, Rp ${total.toLocaleString("id-ID")}) tanggal ${toDateKey(target.date)} di ${target.project.name}`,
      request,
    });
    return NextResponse.json({ id: target.id });
  });
}
