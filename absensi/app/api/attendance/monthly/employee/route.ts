import { prisma } from "../../../../../lib/attendance-store";
import { assertProductionDatabaseTarget } from "../../../../../lib/database-safety";
import { getStatusCode } from "../../../../../lib/attendance-rules";
import {
  getAttendanceDateKey,
  getMonthBounds,
  isAttendanceDayClosed,
  isAttendanceWorkday,
  isValidMonth,
  wasRegisteredByAttendanceClose,
} from "../../../../../lib/attendance-calendar";

type Entry = { time: string; status: string; note: string; checkedAt: string };

type DayDetail = {
  date: string;
  workday: boolean;
  masuk: Entry | null;
  pulang: Entry | null;
  lainnya: Entry | null;
  code: string;
};

const summaryKeyByCode = {
  H: "hadir",
  L: "terlambat",
  I: "izin",
  S: "sakit",
  SITE: "site",
  A: "alpha",
} as const;

export async function GET(request: Request) {
  try {
    await assertProductionDatabaseTarget();
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Database safety check failed." },
      { status: 503 }
    );
  }

  const params = new URL(request.url).searchParams;
  const month = params.get("month") ?? "";
  const employeeId = Number(params.get("employeeId"));
  if (!isValidMonth(month)) {
    return Response.json({ error: "Parameter month harus berformat YYYY-MM" }, { status: 400 });
  }
  if (!Number.isInteger(employeeId) || employeeId < 1) {
    return Response.json({ error: "Parameter employeeId tidak valid" }, { status: 400 });
  }

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, name: true, nickname: true, department: true, createdAt: true },
  });
  if (!employee) return Response.json({ error: "Pegawai tidak ditemukan" }, { status: 404 });

  const { start, end, daysInMonth } = getMonthBounds(month);

  const records = await prisma.attendanceRecord.findMany({
    where: {
      checkedAt: { gte: start, lt: end },
      OR: [
        { employeeId },
        { employeeId: null, name: { equals: employee.name, mode: "insensitive" } },
      ],
    },
    orderBy: { checkedAt: "asc" },
    select: { status: true, note: true, time: true, checkedAt: true },
  });

  const days = new Map<string, DayDetail>();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    days.set(date, { date, workday: isAttendanceWorkday(date), masuk: null, pulang: null, lainnya: null, code: "-" });
  }

  for (const record of records) {
    const detail = days.get(getAttendanceDateKey(record.checkedAt));
    if (!detail) continue;
    const entry: Entry = {
      time: record.time || "-",
      status: record.status,
      note: record.note || "-",
      checkedAt: record.checkedAt.toISOString(),
    };
    if (record.status === "Hadir" || record.status === "Terlambat") {
      detail.masuk ??= entry;
    } else if (record.status === "Pulang") {
      detail.pulang ??= entry;
    } else {
      detail.lainnya = entry;
    }
  }

  const now = new Date();
  const summary = { hadir: 0, terlambat: 0, pulang: 0, izin: 0, sakit: 0, site: 0, alpha: 0 };
  for (const detail of days.values()) {
    const decisive = detail.lainnya ?? detail.masuk;
    if (decisive) {
      detail.code = getStatusCode(decisive.status, decisive.note);
    } else if (
      detail.workday &&
      wasRegisteredByAttendanceClose(detail.date, employee.createdAt) &&
      isAttendanceDayClosed(detail.date, now)
    ) {
      detail.code = "A";
    }

    const summaryKey = summaryKeyByCode[detail.code as keyof typeof summaryKeyByCode];
    if (summaryKey) summary[summaryKey] += 1;
    if (detail.pulang && detail.code !== "SITE") summary.pulang += 1;
  }

  return Response.json({
    month,
    employee: {
      id: employee.id,
      name: employee.name,
      nickname: employee.nickname,
      department: employee.department,
    },
    summary,
    days: [...days.values()],
  });
}
