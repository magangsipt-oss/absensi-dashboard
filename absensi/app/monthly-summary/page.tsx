"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DocumentIcon } from "../_components/portal";
import { formatMonthLabel, getCurrentAttendanceMonth } from "../../lib/attendance-calendar";
import { downloadCsv } from "../../lib/download-csv";

interface MonthlyCell {
  code: string;
  status: string;
  time: string;
  note: string;
}

interface MonthlyEmployee {
  id: number;
  name: string;
  cells: Record<string, MonthlyCell | null>;
}

interface MonthlyState {
  month: string;
  days: number[];
  employees: MonthlyEmployee[];
}


const cellClass: Record<string, string> = {
  H: "bg-emerald-50 text-emerald-700",
  L: "bg-amber-50 text-amber-700",
  P: "bg-sky-50 text-sky-700",
  I: "bg-blue-50 text-blue-700",
  S: "bg-violet-50 text-violet-700",
  A: "bg-rose-50 text-rose-700",
};

export default function MonthlySummaryPage() {
  const router = useRouter();
  const [month, setMonth] = useState("");
  const [report, setReport] = useState<MonthlyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (window.localStorage.getItem("admin_authenticated") !== "true") {
      router.push("/");
      return;
    }
    const timer = window.setTimeout(() => {
      setMonth(new URLSearchParams(window.location.search).get("month") || getCurrentAttendanceMonth());
    }, 0);
    return () => window.clearTimeout(timer);
  }, [router]);

  useEffect(() => {
    if (!month) return;
    fetch(`/api/attendance/monthly?month=${month}`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Gagal memuat rekapitulasi bulanan");
        return response.json() as Promise<MonthlyState>;
      })
      .then(setReport)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Gagal memuat data"))
      .finally(() => setLoading(false));
  }, [month]);

  const exportCsv = () => {
    if (!report) return;
    const header = ["Nama", ...report.days.map(String)];
    const rows = report.employees.map((employee) => [employee.name, ...report.days.map((day) => employee.cells[`${report.month}-${String(day).padStart(2, "0")}`]?.code ?? "-")]);
    downloadCsv(`rekapitulasi-absensi-${report.month}.csv`, [header, ...rows]);
  };

  const totals = useMemo(() => {
    const result: Record<string, number> = {};
    report?.employees.forEach((employee) => Object.values(employee.cells).forEach((cell) => { if (cell) result[cell.code] = (result[cell.code] || 0) + 1; }));
    return result;
  }, [report]);

  return (
    <main className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-[1400px] space-y-6">
        <header className="ui-card ui-rise relative flex flex-col justify-between gap-5 overflow-hidden p-6 sm:p-8 lg:flex-row lg:items-center">
          <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-gradient-to-br from-emerald-200/50 to-teal-100/20 blur-2xl" aria-hidden />
          <div className="relative flex items-center gap-4">
            <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow sm:flex">
              <DocumentIcon className="h-7 w-7" />
            </span>
            <div>
              <p className="ui-eyebrow">Rekapitulasi kehadiran</p>
              <h1 className="ui-title mt-1">Rekap absensi bulanan</h1>
              <p className="ui-subtitle mt-1!">Nama pegawai sebagai baris dan tanggal sebagai kolom</p>
            </div>
          </div>
          <div className="relative flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">Bulan<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="ui-input w-auto py-2 font-mono text-sm font-normal" /></label>
            <button type="button" onClick={exportCsv} disabled={!report} className="ui-btn-primary py-2">Export CSV</button>
            <a href="/admin" className="ui-btn-secondary py-2">Dashboard</a>
          </div>
        </header>

        {(loading || !report || report.month !== month) && (
          <section className="ui-card flex items-center gap-2 p-6 text-sm text-slate-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
            Memuat rekapitulasi...
          </section>
        )}
        {error && <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-medium text-rose-700">{error}</section>}
        {!loading && !error && report && report.month === month && <>
          <section className="ui-card p-6 sm:p-7">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div><p className="ui-eyebrow">Rekapitulasi Kehadiran</p><h2 className="mt-1 text-2xl font-bold capitalize tracking-tight text-slate-900">{formatMonthLabel(report.month)}</h2></div>
              <div className="flex flex-wrap gap-2"><span className="ui-badge bg-emerald-50 px-3 py-1 text-emerald-700 ring-1 ring-inset ring-emerald-200">Hadir <span className="font-mono">{totals.H || 0}</span></span><span className="ui-badge bg-amber-50 px-3 py-1 text-amber-700 ring-1 ring-inset ring-amber-200">Terlambat <span className="font-mono">{totals.L || 0}</span></span><span className="ui-badge bg-blue-50 px-3 py-1 text-blue-700 ring-1 ring-inset ring-blue-200">Izin <span className="font-mono">{totals.I || 0}</span></span><span className="ui-badge bg-rose-50 px-3 py-1 text-rose-700 ring-1 ring-inset ring-rose-200">Alpha <span className="font-mono">{totals.A || 0}</span></span></div>
            </div>
            <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200/80">
              <table className="border-collapse text-center text-sm">
                <thead className="bg-slate-50 text-slate-500"><tr><th className="sticky left-0 z-10 min-w-56 border-b border-r border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide">Nama</th>{report.days.map((day) => <th key={day} className="min-w-11 border-b border-slate-200 px-2 py-3 font-mono text-xs font-semibold">{day}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{report.employees.map((employee) => <tr key={employee.id} className="transition-colors hover:bg-slate-50/70"><th className="sticky left-0 z-[1] border-r border-slate-200 bg-white px-4 py-2 text-left font-semibold text-slate-800"><a href={`/employee-monthly?employeeId=${employee.id}&month=${report.month}`} className="transition hover:text-emerald-700 hover:underline">{employee.name}</a></th>{report.days.map((day) => { const cell = employee.cells[`${report.month}-${String(day).padStart(2, "0")}`]; return <td key={day} className="px-1 py-1"><span title={cell ? `${cell.status} - ${cell.time}${cell.note && cell.note !== "-" ? ` - ${cell.note}` : ""}` : "Belum ada data"} className={`flex h-8 w-9 items-center justify-center rounded-lg font-mono text-xs font-bold ${cell ? cellClass[cell.code] || "bg-slate-100 text-slate-600" : "text-slate-300"}`}>{cell?.code || "-"}</span></td>; })}</tr>)}</tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600"><span className="inline-flex items-center gap-1.5"><b className="flex h-5 w-5 items-center justify-center rounded bg-emerald-50 font-mono text-emerald-700">H</b> Hadir</span><span className="inline-flex items-center gap-1.5"><b className="flex h-5 w-5 items-center justify-center rounded bg-amber-50 font-mono text-amber-700">L</b> Terlambat</span><span className="inline-flex items-center gap-1.5"><b className="flex h-5 w-5 items-center justify-center rounded bg-sky-50 font-mono text-sky-700">P</b> Pulang</span><span className="inline-flex items-center gap-1.5"><b className="flex h-5 w-5 items-center justify-center rounded bg-blue-50 font-mono text-blue-700">I</b> Izin</span><span className="inline-flex items-center gap-1.5"><b className="flex h-5 w-5 items-center justify-center rounded bg-violet-50 font-mono text-violet-700">S</b> Sakit</span><span className="inline-flex items-center gap-1.5"><b className="flex h-5 w-5 items-center justify-center rounded bg-rose-50 font-mono text-rose-700">A</b> Alpha</span><span className="inline-flex items-center gap-1.5"><b className="flex h-5 w-5 items-center justify-center rounded bg-slate-50 font-mono text-slate-400">-</b> Belum ada data</span></div>
          </section>
        </>}
      </div>
    </main>
  );
}
