import { prisma } from "../../../../../lib/attendance-store";
import { assertProductionDatabaseTarget } from "../../../../../lib/database-safety";
import {
  getAttendanceDateKey,
  isAttendanceDayClosed,
  isAttendanceWorkday,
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

function isValidMonth(value: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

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

  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1, -8));
  const end = new Date(Date.UTC(year, monthNumber, 1, -8));
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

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
    const isSite = detail.masuk?.note.trim().toLowerCase() === "site";
    if (detail.lainnya) {
      const note = detail.lainnya.note.trim().toLowerCase();
      if (detail.lainnya.status === "Alpha") detail.code = "A";
      else detail.code = note.startsWith("sakit") ? "S" : "I";
    } else if (isSite) {
      detail.code = "SITE";
    } else if (detail.masuk) {
      detail.code = detail.masuk.status === "Terlambat" ? "L" : "H";
    } else if (
      detail.workday &&
      wasRegisteredByAttendanceClose(detail.date, employee.createdAt) &&
      isAttendanceDayClosed(detail.date, now)
    ) {
      detail.code = "A";
    }

    if (detail.code === "H") summary.hadir += 1;
    if (detail.code === "L") summary.terlambat += 1;
    if (detail.code === "I") summary.izin += 1;
    if (detail.code === "S") summary.sakit += 1;
    if (detail.code === "SITE") summary.site += 1;
    if (detail.code === "A") summary.alpha += 1;
    if (detail.pulang && !isSite) summary.pulang += 1;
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
