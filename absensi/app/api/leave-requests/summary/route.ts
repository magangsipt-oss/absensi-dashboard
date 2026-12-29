import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/attendance-store";
import { toDateKey, withSignedInUser } from "../../../../lib/finance";
import { leaveDayCount, type LeaveStatus, type LeaveType } from "../../../../lib/leave-types";

type Tally = { count: number; days: number };
const emptyTally = (): Tally => ({ count: 0, days: 0 });

/**
 * Rekap pengajuan per pegawai dalam satu tahun (menurut tanggal mulai), khusus admin.
 * Query: ?year=2026. PHL disertai daftar tanggalnya.
 */
export async function GET(request: Request) {
  return withSignedInUser(
    async (user) => {
      if (!user.admin) return NextResponse.json({ error: "Hanya admin." }, { status: 403 });
      const yearParam = Number(new URL(request.url).searchParams.get("year"));
      const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= 2100 ? yearParam : new Date().getUTCFullYear();

      const rows = await prisma.leaveRequest.findMany({
        where: { startDate: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
        orderBy: { startDate: "asc" },
        select: {
          id: true,
          type: true,
          status: true,
          startDate: true,
          endDate: true,
          holidayDate: true,
          employee: { select: { id: true, name: true, department: true } },
        },
      });

      const byEmployee = new Map<
        number,
        {
          employee: { id: number; name: string; department: string };
          approved: Record<string, Tally>;
          pending: Record<string, Tally>;
          rejected: Record<string, Tally>;
          phl: { id: number; startDate: string; endDate: string; holidayDate: string | null; status: string }[];
        }
      >();
      const totals: Record<LeaveStatus, Record<string, Tally>> = { APPROVED: {}, PENDING: {}, REJECTED: {} };

      for (const row of rows) {
        const startDate = toDateKey(row.startDate);
        const endDate = toDateKey(row.endDate);
        const days = leaveDayCount(startDate, endDate);
        const entry =
          byEmployee.get(row.employee.id) ??
          { employee: row.employee, approved: {}, pending: {}, rejected: {}, phl: [] };
        byEmployee.set(row.employee.id, entry);

        const bucket = row.status === "APPROVED" ? entry.approved : row.status === "PENDING" ? entry.pending : entry.rejected;
        const tally = (bucket[row.type] ??= emptyTally());
        tally.count += 1;
        tally.days += days;
        const total = ((totals[row.status as LeaveStatus] ??= {})[row.type] ??= emptyTally());
        total.count += 1;
        total.days += days;

        if ((row.type as LeaveType) === "PHL") {
          entry.phl.push({
            id: row.id,
            startDate,
            endDate,
            holidayDate: row.holidayDate ? toDateKey(row.holidayDate) : null,
            status: row.status,
          });
        }
      }

      const employees = [...byEmployee.values()].sort(
        (a, b) =>
          (b.approved.PHL?.days ?? 0) - (a.approved.PHL?.days ?? 0) ||
          (b.pending.PHL?.days ?? 0) - (a.pending.PHL?.days ?? 0) ||
          a.employee.name.localeCompare(b.employee.name)
      );
      return NextResponse.json({ year, totals, employees });
    },
    "Gagal memuat rekap pengajuan.",
    "Leave summary"
  );
}
