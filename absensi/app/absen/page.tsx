"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ClockIcon, PageHeader, PortalPage } from "../_components/portal";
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
      <PageHeader
        title="Riwayat absen"
        tone="emerald"
        icon={<ClockIcon className="h-7 w-7" />}
        subtitle={<span className="capitalize">{month ? formatMonthLabel(month) : " "}</span>}
        actions={
          <label className="flex items-center gap-2 text-sm font-medium text-slate-600">
          Bulan
          <input
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="ui-input w-auto py-2"
          />
        </label>
        }
      />

      {error && <p role="alert" className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {!shown && !error && <div className="mt-6 h-64 animate-pulse rounded-3xl bg-slate-100" aria-hidden />}

      {shown && (
        <>
          <dl className="ui-rise mt-7 grid grid-cols-3 gap-3 sm:grid-cols-6">
            <SummaryTile label="Hadir" value={shown.summary.hadir} className="text-emerald-700" />
            <SummaryTile label="Terlambat" value={shown.summary.terlambat} className="text-amber-700" />
            <SummaryTile label="Izin" value={shown.summary.izin} className="text-blue-700" />
            <SummaryTile label="Sakit" value={shown.summary.sakit} className="text-violet-700" />
            <SummaryTile label="Site" value={shown.summary.site} className="text-teal-700" />
            <SummaryTile label="Alpha" value={shown.summary.alpha} className="text-rose-700" />
          </dl>

          <section className="ui-card ui-rise mt-6 overflow-hidden">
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
    <div className="ui-card rounded-2xl px-3 py-3.5 text-center">
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className={`mt-0.5 text-2xl font-extrabold tabular-nums ${className}`}>{value}</dd>
    </div>
  );
}

function DayRow({ day }: { day: MonthDay }) {
  const label = attendanceCodeLabel[day.code];
  const note = day.lainnya?.note && day.lainnya.note !== "-" ? day.lainnya.note : null;
  return (
    <li className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50/70 sm:px-6">
      <span className="w-20 shrink-0 text-sm font-semibold capitalize text-slate-800">{dayLabel(day.date)}</span>
      <span className="min-w-0 flex-1">
        {label ? (
          <span className={`ui-badge ${label.className}`}>{label.text}</span>
        ) : (
          <span className="text-xs text-slate-400">-</span>
        )}
        {note && <span className="ml-2 truncate text-xs text-slate-500">{note}</span>}
      </span>
      <span className="flex shrink-0 gap-4 text-sm font-bold tabular-nums text-slate-700">
        <span title="Jam masuk">{day.masuk?.time ?? "--:--"}</span>
        <span className="text-slate-400" title="Jam pulang">{day.pulang?.time ?? "--:--"}</span>
      </span>
    </li>
  );
}
