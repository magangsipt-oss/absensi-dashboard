export const attendanceTimeZone = "Asia/Makassar";
const attendanceCloseSeconds = 19 * 60 * 60;

const dateKeyFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: attendanceTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: attendanceTimeZone,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const monthKeyFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: attendanceTimeZone,
  year: "numeric",
  month: "2-digit",
});

const monthLabelFormat = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });

/** WITA date as YYYY-MM-DD. */
export function getAttendanceDateKey(date: Date) {
  return dateKeyFormat.format(date);
}

function getAttendanceTimeParts(date: Date) {
  const values = Object.fromEntries(timeFormat.formatToParts(date).map(({ type, value }) => [type, Number(value)]));
  return { hour: values.hour, minute: values.minute, second: values.second };
}

export function getAttendanceTimeSeconds(date: Date) {
  const { hour, minute, second } = getAttendanceTimeParts(date);
  return hour * 60 * 60 + minute * 60 + second;
}

/** WITA time as HH:MM. */
export function formatAttendanceTime(date: Date) {
  const { hour, minute } = getAttendanceTimeParts(date);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Start (inclusive) and end (exclusive) of the WITA day containing `date`. */
export function getAttendanceDayBounds(date: Date) {
  const [year, month, day] = getAttendanceDateKey(date).split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, day, -8));
  const end = new Date(Date.UTC(year, month - 1, day + 1, -8));
  return { start, end };
}

export function isValidMonth(value: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** WITA bounds of a YYYY-MM month. */
export function getMonthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, monthNumber - 1, 1, -8));
  const end = new Date(Date.UTC(year, monthNumber, 1, -8));
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { start, end, year, monthNumber, daysInMonth };
}

export function getCurrentAttendanceMonth(now = new Date()) {
  return monthKeyFormat.format(now);
}

export function formatMonthLabel(month: string) {
  return monthLabelFormat.format(new Date(`${month}-01T00:00:00Z`));
}

export function isAttendanceWorkday(dateKey: string) {
  const weekday = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

export function isAttendanceDayClosed(dateKey: string, now: Date) {
  const todayKey = getAttendanceDateKey(now);
  return dateKey < todayKey || (dateKey === todayKey && getAttendanceTimeSeconds(now) > attendanceCloseSeconds);
}

export function wasRegisteredByAttendanceClose(dateKey: string, createdAt: Date) {
  const createdDateKey = getAttendanceDateKey(createdAt);
  return createdDateKey < dateKey ||
    (createdDateKey === dateKey && getAttendanceTimeSeconds(createdAt) <= attendanceCloseSeconds);
}

export function getAttendanceAcademicYear(date: Date) {
  const [year, month] = getAttendanceDateKey(date).split("-").map(Number);
  return month >= 9 ? year : year - 1;
}
