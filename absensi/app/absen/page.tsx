"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PortalPage } from "../_components/portal";
import { formatMonthLabel, getCurrentAttendanceMonth } from "../../lib/attendance-calendar";
import { attendanceCodeLabel } from "../../lib/attendance-codes";
import type { EmployeeMonthReport, MonthDay } from "../../lib/employee-month";

const dayLabelFormat = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", timeZone: "UTC" });
const dayLabel = (date: string) => dayLabelFormat.format(new Date(`${date}T00:00:00Z`));

export default function MyAttendancePage() {
  const router = useRouter();
  const [month, setMonth] = useState("");
  const [report, setReport] = useState<EmployeeMonthReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setMonth(getCurrentAttendanceMonth()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!month) return;
    let cancelled = false;
    const load = async () => {
      const response = await fetch(`/api/employee/attendance?month=${month}`, { cache: "no-store" }).catch(() => null);
      if (cancelled) return;
      if (response?.status === 401) {
        router.replace("/");
        return;
      }
      const data = (await response?.json().catch(() => null)) as (EmployeeMonthReport & { error?: string }) | null;
      if (cancelled) return;
      if (!response?.ok || !data) {
        setError(data?.error ?? "Gagal memuat riwayat absen.");
        return;
      }
      setError("");
      setReport(data);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [month, router]);

  const shown = report && report.month === month ? report : null;
  const days = shown ? [...shown.days].reverse().filter((day) => day.code !== "-" || day.masuk || day.pulang) : [];

  return (
    <PortalPage>
      <Link href="/beranda" className="text-sm font-medium text-slate-500 hover:text-slate-800">← Kembali ke beranda</Link>

      <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Riwayat absen</h1>
          <p className="mt-1 capitalize text-slate-500">{month ? formatMonthLabel(month) : " "}</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
          Bulan
          <input
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-800"
          />
        </label>
      </div>

      {error && <p role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {!shown && !error && <div className="mt-6 h-64 animate-pulse rounded-3xl bg-slate-100" aria-hidden />}

      {shown && (
        <>
          <dl className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-6">
            <SummaryTile label="Hadir" value={shown.summary.hadir} className="text-emerald-700" />
            <SummaryTile label="Terlambat" value={shown.summary.terlambat} className="text-amber-700" />
            <SummaryTile label="Izin" value={shown.summary.izin} className="text-blue-700" />
            <SummaryTile label="Sakit" value={shown.summary.sakit} className="text-violet-700" />
            <SummaryTile label="Site" value={shown.summary.site} className="text-teal-700" />
            <SummaryTile label="Alpha" value={shown.summary.alpha} className="text-rose-700" />
          </dl>

          <section className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {days.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-slate-500">Belum ada catatan absen di bulan ini.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {days.map((day) => (
                  <DayRow key={day.date} day={day} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </PortalPage>
  );
}

function SummaryTile({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-3 py-3 text-center">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`mt-0.5 text-xl font-bold ${className}`}>{value}</dd>
    </div>
  );
}

function DayRow({ day }: { day: MonthDay }) {
  const label = attendanceCodeLabel[day.code];
  const note = day.lainnya?.note && day.lainnya.note !== "-" ? day.lainnya.note : null;
  return (
    <li className="flex items-center gap-4 px-5 py-3.5 sm:px-6">
      <span className="w-20 shrink-0 text-sm font-medium capitalize text-slate-700">{dayLabel(day.date)}</span>
      <span className="min-w-0 flex-1">
        {label ? (
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${label.className}`}>{label.text}</span>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        )}
        {note && <span className="ml-2 truncate text-xs text-slate-500">{note}</span>}
      </span>
      <span className="flex shrink-0 gap-4 font-mono text-sm text-slate-700">
        <span title="Jam masuk">{day.masuk?.time ?? "--:--"}</span>
        <span className="text-slate-400" title="Jam pulang">{day.pulang?.time ?? "--:--"}</span>
      </span>
    </li>
  );
}
