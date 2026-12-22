/** Label dan warna untuk kode rekap absensi (H, L, I, S, SITE, A). */
export const attendanceCodeLabel: Record<string, { text: string; className: string }> = {
  H: { text: "Hadir", className: "bg-emerald-50 text-emerald-700" },
  L: { text: "Terlambat", className: "bg-amber-50 text-amber-700" },
  I: { text: "Izin", className: "bg-blue-50 text-blue-700" },
  S: { text: "Sakit", className: "bg-violet-50 text-violet-700" },
  SITE: { text: "Site", className: "bg-teal-50 text-teal-700" },
  A: { text: "Alpha", className: "bg-rose-50 text-rose-700" },
};
