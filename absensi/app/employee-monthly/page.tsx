"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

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

const currentWitaMonth = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar", year: "numeric", month: "2-digit" }).format(new Date());

const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", timeZone: "UTC" });

const codeLabel: Record<string, { text: string; className: string }> = {
  H: { text: "Hadir", className: "bg-emerald-50 text-emerald-700" },
  L: { text: "Terlambat", className: "bg-amber-50 text-amber-700" },
  I: { text: "Izin", className: "bg-blue-50 text-blue-700" },
  S: { text: "Sakit", className: "bg-violet-50 text-violet-700" },
  SITE: { text: "Site", className: "bg-teal-50 text-teal-700" },
  A: { text: "Alpha", className: "bg-rose-50 text-rose-700" },
};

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
      setMonth(params.get("month") || currentWitaMonth());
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
      codeLabel[day.code]?.text ?? "-",
      day.masuk?.time ?? "-",
      day.masuk?.status ?? "-",
      day.pulang?.time ?? "-",
      day.lainnya?.note ?? (day.masuk?.note && day.masuk.note !== "-" ? day.masuk.note : "-"),
    ]);
    const csv = [header, ...rows].map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `absensi-${report.employee.name.replace(/\s+/g, "-")}-${report.month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const showReport = report && String(report.employee.id) === employeeId && report.month === month;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 to-indigo-50 px-4 py-8 text-slate-800 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-col justify-between gap-4 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm lg:flex-row lg:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-indigo-600">Absensi pegawai</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900">Absen per pegawai per bulan</h1>
          </div>
          <a href="/admin" className="self-start rounded-full border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 lg:self-auto">
            ← Kembali
          </a>
        </header>

        <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm font-semibold text-slate-600">
            Pegawai
            <select
              value={employeeId}
              onChange={(event) => setEmployeeId(event.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 font-normal text-slate-800"
            >
              <option value="">Pilih pegawai...</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name}{employee.department ? ` (${employee.department})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-slate-600">
            Bulan
            <input
              type="month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 font-normal text-slate-800"
            />
          </label>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!showReport}
            className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Export CSV
          </button>
        </section>

        {error && <section className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-700">{error}</section>}
        {!employeeId && <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-500">Pilih pegawai untuk melihat absensinya.</section>}
        {employeeId && loading && !showReport && <section className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-500">Memuat absensi...</section>}

        {showReport && (
          <section className="rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">{report.employee.name}</h2>
                <p className="capitalize text-slate-500">{monthLabel(report.month)} · {report.employee.department}</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">Hadir {report.summary.hadir}</span>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">Terlambat {report.summary.terlambat}</span>
                <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">Pulang {report.summary.pulang}</span>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700">Izin {report.summary.izin}</span>
                <span className="rounded-full bg-violet-50 px-3 py-1 text-violet-700">Sakit {report.summary.sakit}</span>
                <span className="rounded-full bg-teal-50 px-3 py-1 text-teal-700">Site {report.summary.site}</span>
                <span className="rounded-full bg-rose-50 px-3 py-1 text-rose-700">Alpha {report.summary.alpha}</span>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-sm">
                <thead className="bg-slate-50 text-left text-slate-700">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Tanggal</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Jam masuk</th>
                    <th className="px-4 py-3 font-semibold">Jam pulang</th>
                    <th className="px-4 py-3 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.days.map((day) => {
                    const label = codeLabel[day.code];
                    const note = day.lainnya?.note ?? (day.masuk?.note && day.masuk.note !== "-" ? day.masuk.note : "");
                    return (
                      <tr key={day.date} className={day.workday ? "" : "bg-slate-50/60 text-slate-400"}>
                        <td className="px-4 py-2 capitalize">{dayLabel(day.date)}</td>
                        <td className="px-4 py-2">
                          {label ? (
                            <span className={`rounded-md px-2 py-1 text-xs font-semibold ${label.className}`}>{label.text}</span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2 font-mono">{day.masuk?.time ?? "-"}</td>
                        <td className="px-4 py-2 font-mono">{day.pulang?.time ?? "-"}</td>
                        <td className="px-4 py-2 text-slate-600">{note || "-"}</td>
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
