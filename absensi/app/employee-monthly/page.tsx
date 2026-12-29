"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RequestIcon } from "../_components/portal";
import { formatMonthLabel, getCurrentAttendanceMonth } from "../../lib/attendance-calendar";
import { downloadCsv } from "../../lib/download-csv";
import { attendanceCodeLabel } from "../../lib/attendance-codes";

interface EmployeeOption {
  id: number;
  name: string;
  department?: string;
}

interface Entry {
  time: string;
  status: string;
  note: string;
  checkedAt: string;
}

interface DayDetail {
  date: string;
  workday: boolean;
  masuk: Entry | null;
  pulang: Entry | null;
  lainnya: Entry | null;
  code: string;
}

interface Report {
  month: string;
  employee: { id: number; name: string; nickname: string; department: string };
  summary: Record<"hadir" | "terlambat" | "pulang" | "izin" | "sakit" | "site" | "alpha", number>;
  days: DayDetail[];
}

const dayLabelFormat = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", timeZone: "UTC" });
const dayLabel = (date: string) => dayLabelFormat.format(new Date(`${date}T00:00:00Z`));

const dayNote = (day: DayDetail) =>
  day.lainnya?.note ?? (day.masuk?.note && day.masuk.note !== "-" ? day.masuk.note : "-");

export default function EmployeeMonthlyPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [month, setMonth] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (window.localStorage.getItem("admin_authenticated") !== "true") {
      router.push("/");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const timer = window.setTimeout(() => {
      setMonth(params.get("month") || getCurrentAttendanceMonth());
      setEmployeeId(params.get("employeeId") || "");
    }, 0);
    fetch("/api/employees")
      .then((response) => response.json())
      .then((data: { employees?: EmployeeOption[] }) =>
        setEmployees([...(data.employees ?? [])].sort((a, b) => a.name.localeCompare(b.name)))
      )
      .catch(() => setError("Gagal memuat daftar pegawai"));
    return () => window.clearTimeout(timer);
  }, [router]);

  useEffect(() => {
    if (!month || !employeeId) return;
    let cancelled = false;
    const run = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/attendance/monthly/employee?employeeId=${employeeId}&month=${month}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data?.error || "Gagal memuat absensi pegawai");
        if (!cancelled) setReport(data as Report);
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Gagal memuat data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    window.history.replaceState(null, "", `?employeeId=${employeeId}&month=${month}`);
    return () => {
      cancelled = true;
    };
  }, [employeeId, month]);

  const exportCsv = () => {
    if (!report) return;
    const header = ["Tanggal", "Status", "Jam masuk", "Status masuk", "Jam pulang", "Keterangan"];
    const rows = report.days.map((day) => [
      day.date,
      attendanceCodeLabel[day.code]?.text ?? "-",
      day.masuk?.time ?? "-",
      day.masuk?.status ?? "-",
      day.pulang?.time ?? "-",
      dayNote(day),
    ]);
    downloadCsv(`absensi-${report.employee.name.replace(/\s+/g, "-")}-${report.month}.csv`, [header, ...rows]);
  };

  const showReport = report && String(report.employee.id) === employeeId && report.month === month;

  return (
    <main className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="ui-card ui-rise relative flex flex-col justify-between gap-4 overflow-hidden p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-gradient-to-br from-emerald-200/50 to-teal-100/20 blur-2xl" aria-hidden />
          <div className="relative flex items-center gap-4">
            <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow sm:flex">
              <RequestIcon className="h-7 w-7" />
            </span>
            <div>
              <p className="ui-eyebrow">Absensi pegawai</p>
              <h1 className="ui-title mt-1">Absen per pegawai per bulan</h1>
            </div>
          </div>
          <a href="/admin" className="ui-btn-secondary relative self-start lg:self-auto">
            ← Kembali
          </a>
        </header>

        <section className="ui-card flex flex-wrap items-end gap-4 p-5 sm:p-6">
          <label className="flex min-w-64 flex-1 flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Pegawai
            <select
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              className="ui-input text-sm normal-case tracking-normal"
            >
              <option value="">Pilih pegawai...</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name}{employee.department ? ` (${employee.department})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Bulan
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="ui-input font-mono text-sm normal-case tracking-normal"
            />
          </label>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!showReport}
            className="ui-btn-primary"
          >
            Export CSV
          </button>
        </section>

        {error && <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm font-medium text-rose-700">{error}</section>}
        {!employeeId && (
          <section className="ui-card flex flex-col items-center gap-3 border-dashed p-10 text-center text-sm text-slate-500">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <RequestIcon className="h-6 w-6" />
            </span>
            Pilih pegawai untuk melihat absensinya.
          </section>
        )}
        {employeeId && loading && !showReport && (
          <section className="ui-card flex items-center gap-2 p-5 text-sm text-slate-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
            Memuat absensi...
          </section>
        )}

        {showReport && (
          <section className="ui-card ui-rise overflow-hidden">
            <div className="flex flex-col justify-between gap-4 p-6 sm:p-7">
              <div className="flex items-center gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 text-lg font-bold text-emerald-700">
                  {report.employee.name.charAt(0).toUpperCase()}
                </span>
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900">{report.employee.name}</h2>
                  <p className="capitalize text-slate-500">{formatMonthLabel(report.month)} · {report.employee.department}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {[
                  ["Hadir", report.summary.hadir, "border-emerald-100 bg-emerald-50/70 text-emerald-700"],
                  ["Terlambat", report.summary.terlambat, "border-amber-100 bg-amber-50/70 text-amber-700"],
                  ["Pulang", report.summary.pulang, "border-sky-100 bg-sky-50/70 text-sky-700"],
                  ["Izin", report.summary.izin, "border-blue-100 bg-blue-50/70 text-blue-700"],
                  ["Sakit", report.summary.sakit, "border-violet-100 bg-violet-50/70 text-violet-700"],
                  ["Site", report.summary.site, "border-teal-100 bg-teal-50/70 text-teal-700"],
                  ["Alpha", report.summary.alpha, "border-rose-100 bg-rose-50/70 text-rose-700"],
                ].map(([label, value, tone]) => (
                  <div key={String(label)} className={`rounded-xl border px-3 py-2.5 ${tone}`}>
                    <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">{label}</p>
                    <p className="mt-0.5 font-mono text-xl font-bold text-slate-900">{value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border-t border-slate-100">
              <table className="ui-table min-w-[620px]">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Status</th>
                    <th>Jam masuk</th>
                    <th>Jam pulang</th>
                    <th>Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {report.days.map((day) => {
                    const label = attendanceCodeLabel[day.code];
                    const note = dayNote(day);
                    return (
                      <tr key={day.date} className={day.workday ? "" : "bg-slate-50/70 [&>td]:text-slate-400"}>
                        <td className="py-2.5! font-medium capitalize">{dayLabel(day.date)}</td>
                        <td className="py-2.5!">
                          {label ? (
                            <span className={`ui-badge rounded-full ${label.className}`}>{label.text}</span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="py-2.5! font-mono">{day.masuk?.time ?? "-"}</td>
                        <td className="py-2.5! font-mono">{day.pulang?.time ?? "-"}</td>
                        <td className="py-2.5! text-slate-500">{note || "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
