import { prisma } from "./attendance-store";
import { getAttendanceDayBounds, getAttendanceTimeSeconds } from "./attendance-calendar";

export type FingerprintAttendanceStatus = "Hadir" | "Terlambat" | "Pulang";

// Jadwal absensi (WITA), dalam menit sejak 00:00.
const checkInStart = 1 * 60; // 01:00
const lateStart = 8 * 60 + 20; // 08:20 mulai terlambat
const lateLimit = 9 * 60 + 30; // 09:30 batas akhir (inklusif)
const checkOutStart = 16 * 60 + 50; // 16:50
const checkOutEnd = 19 * 60; // 19:00 (inklusif)

export const attendanceScheduleMessage =
  "Absen ditolak. Jadwal WITA: 01:00-08:19 hadir, 08:20-09:30 terlambat, 16:50-19:00 pulang.";

export const checkOutWithoutCheckInMessage =
  "Absen pulang ditolak karena belum absen masuk (hadir/terlambat) hari ini.";

export function getFingerprintAttendanceStatus(date: Date): FingerprintAttendanceStatus | null {
  const minutes = Math.floor(getAttendanceTimeSeconds(date) / 60);
  if (minutes >= checkInStart && minutes < lateStart) return "Hadir";
  if (minutes >= lateStart && minutes <= lateLimit) return "Terlambat";
  if (minutes >= checkOutStart && minutes <= checkOutEnd) return "Pulang";
  return null;
}

/**
 * Cek scan terhadap absensi hari ini dengan satu query:
 * - Pulang tanpa absen masuk -> ditolak
 * - status yang sama sudah tercatat -> duplikat
 */
export async function checkScanAgainstToday(employeeId: number, status: FingerprintAttendanceStatus, at: Date) {
  const { start, end } = getAttendanceDayBounds(at);
  const today = await prisma.attendanceRecord.findMany({
    where: {
      employeeId,
      status: { in: ["Hadir", "Terlambat", "Pulang"] as never },
      checkedAt: { gte: start, lt: end },
    },
    orderBy: { checkedAt: "desc" },
    select: { id: true, status: true, time: true, checkedAt: true },
  });
  const isCheckIn = (recordStatus: string) => recordStatus !== "Pulang";
  if (status === "Pulang" && !today.some((record) => isCheckIn(record.status))) {
    return { kind: "rejected", message: checkOutWithoutCheckInMessage } as const;
  }
  const duplicate = today.find((record) => isCheckIn(record.status) === isCheckIn(status));
  return duplicate ? ({ kind: "duplicate", record: duplicate } as const) : ({ kind: "ok" } as const);
}

/** Kode rekap: H, L, P, I, S, A, atau SITE. */
export function getStatusCode(status: string, note: string) {
  const normalizedNote = note.trim().toLowerCase();
  if (status === "Hadir" && normalizedNote === "site") return "SITE";
  if (status === "Alpha") return "A";
  if (status === "Izin") return normalizedNote.startsWith("sakit") ? "S" : "I";
  if (status === "Terlambat") return "L";
  if (status === "Pulang") return "P";
  return "H";
}
