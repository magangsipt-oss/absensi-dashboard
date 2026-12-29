/** Jenis dan status pengajuan. Dipakai server dan halaman. */
export const leaveTypes = {
  IZIN: { label: "Izin", hint: "Keperluan pribadi atau keluarga." },
  SAKIT: { label: "Sakit", hint: "Lampirkan surat dokter kalau ada." },
  PHL: { label: "Pengganti Hari Libur (PHL)", hint: "Libur pengganti karena sudah masuk kerja di hari libur." },
  DISPENSASI: { label: "Dispensasi", hint: "Tugas kantor, kegiatan resmi, atau keperluan khusus." },
} as const;

export type LeaveType = keyof typeof leaveTypes;

export const leaveStatuses = {
  PENDING: { label: "Menunggu" },
  APPROVED: { label: "Disetujui" },
  REJECTED: { label: "Ditolak" },
} as const;

export type LeaveStatus = keyof typeof leaveStatuses;

export const maxLeaveDays = 31;

export function isLeaveType(value: unknown): value is LeaveType {
  return typeof value === "string" && value in leaveTypes;
}

export function isLeaveStatus(value: unknown): value is LeaveStatus {
  return typeof value === "string" && value in leaveStatuses;
}

/** Jumlah hari dari tanggal mulai sampai selesai (termasuk keduanya). Tanggal format YYYY-MM-DD. */
export function leaveDayCount(startDate: string, endDate: string) {
  return Math.round((Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000) + 1;
}

const shortDate = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

/** "29 Des 2026" atau "29 Des 2026 – 30 Des 2026". Tanggal format YYYY-MM-DD. */
export function formatLeaveRange(startDate: string, endDate: string) {
  const start = shortDate.format(new Date(`${startDate}T00:00:00Z`));
  return startDate === endDate ? start : `${start} – ${shortDate.format(new Date(`${endDate}T00:00:00Z`))}`;
}

export function leaveTypeLabel(type: string) {
  return type in leaveTypes ? leaveTypes[type as LeaveType].label : type;
}
