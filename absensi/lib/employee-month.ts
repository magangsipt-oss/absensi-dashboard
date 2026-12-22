import { prisma } from "./attendance-store";
import { getStatusCode } from "./attendance-rules";
import {
  getAttendanceDateKey,
  getMonthBounds,
  isAttendanceDayClosed,
  isAttendanceWorkday,
  wasRegisteredByAttendanceClose,
} from "./attendance-calendar";

export type MonthEntry = { time: string; status: string; note: string; checkedAt: string };

export type MonthDay = {
  date: string;
  workday: boolean;
  masuk: MonthEntry | null;
  pulang: MonthEntry | null;
  lainnya: MonthEntry | null;
  code: string;
};

export type EmployeeMonthReport = {
  month: string;
  employee: { id: number; name: string; nickname: string; department: string };
  summary: Record<"hadir" | "terlambat" | "pulang" | "izin" | "sakit" | "site" | "alpha", number>;
  days: MonthDay[];
};

const summaryKeyByCode = {
  H: "hadir",
  L: "terlambat",
  I: "izin",
  S: "sakit",
  SITE: "site",
  A: "alpha",
} as const;

/** Rekap satu pegawai dalam satu bulan (YYYY-MM). Null kalau pegawai tidak ada. */
export async function getEmployeeMonthReport(employeeId: number, month: string): Promise<EmployeeMonthReport | null> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: { id: true, name: true, nickname: true, department: true, createdAt: true },
  });
  if (!employee) return null;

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

  const days = new Map<string, MonthDay>();
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    days.set(date, { date, workday: isAttendanceWorkday(date), masuk: null, pulang: null, lainnya: null, code: "-" });
  }

  for (const record of records) {
    const detail = days.get(getAttendanceDateKey(record.checkedAt));
    if (!detail) continue;
    const entry: MonthEntry = {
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

  return {
    month,
    employee: { id: employee.id, name: employee.name, nickname: employee.nickname, department: employee.department },
    summary,
    days: [...days.values()],
  };
}
