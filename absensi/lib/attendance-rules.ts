export type FingerprintAttendanceStatus = "Hadir" | "Terlambat" | "Pulang";

const attendanceTimeZone = "Asia/Makassar";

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

function getWitaMinutes(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: attendanceTimeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  return (values.hour % 24) * 60 + values.minute;
}

export function getWitaDayBounds(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: attendanceTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  const start = new Date(Date.UTC(year, month - 1, day, -8));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 1);
  return { start, end };
}

export function getFingerprintAttendanceStatus(date: Date): FingerprintAttendanceStatus | null {
  const minutes = getWitaMinutes(date);
  if (minutes >= checkInStart && minutes < lateStart) return "Hadir";
  if (minutes >= lateStart && minutes <= lateLimit) return "Terlambat";
  if (minutes >= checkOutStart && minutes <= checkOutEnd) return "Pulang";
  return null;
}
