import { NextResponse } from "next/server";
import { prisma } from "../../../lib/attendance-store";
import { actorOf, logActivity } from "../../../lib/activity-log";
import { cleanText, isValidDateKey, parseId, toDateKey, withSignedInUser } from "../../../lib/finance";
import { formatLeaveRange, leaveDayCount, maxLeaveDays } from "../../../lib/leave-types";
import type { CurrentUser } from "../../../lib/employee-session";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

function withAdmin(handler: (user: CurrentUser) => Promise<Response>) {
  return withSignedInUser(
    async (user) => (user.admin ? handler(user) : bad("Hanya admin.", 403)),
    "Gagal memproses jumlah PHL.",
    "PHL balance"
  );
}

const creditSelect = {
  id: true,
  employeeId: true,
  days: true,
  workDate: true,
  note: true,
  createdBy: true,
  createdAt: true,
} as const;

/**
 * Saldo PHL. Admin: semua pegawai. Pegawai: hanya saldonya sendiri (riwayat tambahan tidak dikirim).
 * dimiliki = total hari yang ditambahkan admin; terpakai = hari PHL yang disetujui;
 * menunggu = hari PHL yang belum diputuskan; sisa = dimiliki − terpakai.
 */
export async function GET() {
  return withSignedInUser(
    async (user) => {
      if (!user.admin && !user.employeeId) return bad("Silakan masuk dulu.", 401);
      const own = user.admin ? {} : { employeeId: user.employeeId! };
      const [employees, credits, requests] = await Promise.all([
        prisma.employee.findMany({
          where: user.admin
            ? { OR: [{ fingerprintMappings: { some: {} } }, { phlCredits: { some: {} } }, { leaveRequests: { some: { type: "PHL" } } }] }
            : { id: user.employeeId! },
          orderBy: { name: "asc" },
          select: { id: true, name: true, department: true, nim: true },
        }),
        prisma.phlCredit.findMany({ where: own, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: creditSelect }),
        prisma.leaveRequest.findMany({
          where: { ...own, type: "PHL", status: { in: ["APPROVED", "PENDING"] } },
          select: { employeeId: true, status: true, startDate: true, endDate: true },
        }),
      ]);

      const rows = new Map(
        employees.map((employee) => [
          employee.id,
          { employee, granted: 0, used: 0, pending: 0, remaining: 0, credits: [] as ReturnType<typeof serializeCredit>[] },
        ])
      );
      for (const credit of credits) {
        const row = rows.get(credit.employeeId);
        if (!row) continue;
        row.granted += credit.days;
        row.credits.push(serializeCredit(credit));
      }
      for (const request of requests) {
        const row = rows.get(request.employeeId);
        if (!row) continue;
        const days = leaveDayCount(toDateKey(request.startDate), toDateKey(request.endDate));
        if (request.status === "APPROVED") row.used += days;
        else row.pending += days;
      }
      const list = [...rows.values()].map((row) => ({
        ...row,
        remaining: row.granted - row.used,
        credits: user.admin ? row.credits : [],
      }));
      const totals = list.reduce(
        (sum, row) => ({
          granted: sum.granted + row.granted,
          used: sum.used + row.used,
          pending: sum.pending + row.pending,
          remaining: sum.remaining + row.remaining,
        }),
        { granted: 0, used: 0, pending: 0, remaining: 0 }
      );
      return NextResponse.json({ employees: list, totals });
    },
    "Gagal memuat jumlah PHL.",
    "PHL balance"
  );
}

/** Tambah saldo PHL. Body: { employeeId, days (1–31), workDate?: "YYYY-MM-DD", note? } */
export async function POST(request: Request) {
  return withAdmin(async (user) => {
    const payload = await request.json().catch(() => ({}));
    const employeeId = parseId(payload.employeeId);
    if (!employeeId) return bad("Pilih pegawai.");
    const days = Number(payload.days);
    if (!Number.isInteger(days) || days < 1 || days > maxLeaveDays) return bad(`Jumlah hari harus 1 sampai ${maxLeaveDays}.`);
    const workDate = payload.workDate ? String(payload.workDate) : "";
    if (workDate && !isValidDateKey(workDate)) return bad("Tanggal masuk tidak valid.");
    const note = cleanText(payload.note, 300);

    const employee = await prisma.employee.findUnique({ where: { id: employeeId }, select: { name: true } });
    if (!employee) return bad("Pegawai tidak ditemukan.", 404);

    const credit = await prisma.phlCredit.create({
      data: {
        employeeId,
        days,
        workDate: workDate ? new Date(`${workDate}T00:00:00Z`) : null,
        note,
        createdBy: user.name,
      },
      select: creditSelect,
    });
    await logActivity({
      category: "leave",
      action: "phl_credit_added",
      actor: actorOf(user),
      message: `menambah jumlah PHL ${employee.name} +${days} hari${workDate ? ` (masuk ${formatLeaveRange(workDate, workDate)})` : ""}`,
      request,
    });
    return NextResponse.json({ credit: serializeCredit(credit) });
  });
}

/** Hapus satu tambahan saldo. Query: ?id= */
export async function DELETE(request: Request) {
  return withAdmin(async (user) => {
    const id = parseId(new URL(request.url).searchParams.get("id"));
    if (!id) return bad("id tidak valid.");
    const credit = await prisma.phlCredit.findUnique({
      where: { id },
      select: { days: true, employee: { select: { name: true } } },
    });
    if (!credit) return bad("Data PHL tidak ditemukan.", 404);
    await prisma.phlCredit.deleteMany({ where: { id } });
    await logActivity({
      category: "leave",
      action: "phl_credit_deleted",
      actor: actorOf(user),
      message: `menghapus jumlah PHL ${credit.employee.name} (${credit.days} hari)`,
      request,
    });
    return NextResponse.json({ ok: true });
  });
}

function serializeCredit(credit: {
  id: number;
  days: number;
  workDate: Date | null;
  note: string;
  createdBy: string;
  createdAt: Date;
}) {
  return {
    id: credit.id,
    days: credit.days,
    workDate: credit.workDate ? toDateKey(credit.workDate) : null,
    note: credit.note,
    createdBy: credit.createdBy,
    createdAt: credit.createdAt.toISOString(),
  };
}
