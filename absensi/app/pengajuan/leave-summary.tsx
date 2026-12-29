"use client";

import { Fragment, useEffect, useState } from "react";
import { leaveStatuses, type LeaveStatus } from "../../lib/leave-types";

type Tally = { count: number; days: number };
type Bucket = Partial<Record<string, Tally>>;

interface SummaryEmployee {
  employee: { id: number; name: string; department: string };
  approved: Bucket;
  pending: Bucket;
  rejected: Bucket;
  phl: { id: number; startDate: string; endDate: string; holidayDate: string | null; status: LeaveStatus }[];
}

interface Summary {
  year: number;
  totals: Record<LeaveStatus, Bucket>;
  employees: SummaryEmployee[];
}

const otherTypes = [
  { key: "IZIN", label: "Izin" },
  { key: "SAKIT", label: "Sakit" },
  { key: "DISPENSASI", label: "Dispensasi" },
];

const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const formatDate = (key: string) => dateFormat.format(new Date(`${key}T00:00:00Z`));
const statusStyle: Record<LeaveStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700",
  APPROVED: "bg-emerald-50 text-emerald-700",
  REJECTED: "bg-rose-50 text-rose-700",
};

/** Rekap PHL (dan jenis lain) per pegawai untuk satu tahun. Khusus admin. */
export function LeaveSummary() {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const run = async () => {
      const response = await fetch(`/api/leave-requests/summary?year=${year}`, { cache: "no-store" }).catch(() => null);
      const data = (await response?.json().catch(() => null)) as (Summary & { error?: string }) | null;
      if (!active) return;
      if (!response?.ok || !data) {
        setError(data?.error ?? "Gagal memuat rekap.");
        return;
      }
      setSummary(data);
      setError("");
    };
    void run();
    return () => {
      active = false;
    };
  }, [year]);

  const shown = summary?.year === year ? summary : null;
  const phlApproved = shown?.totals.APPROVED?.PHL;
  const phlPending = shown?.totals.PENDING?.PHL;
  const phlEmployees = shown?.employees.filter((item) => item.approved.PHL || item.pending.PHL || item.rejected.PHL).length ?? 0;

  return (
    <section className="ui-card ui-rise mt-6 overflow-hidden" aria-label="Rekap pengajuan">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Rekap PHL per pegawai</h2>
          <p className="text-sm text-slate-500">Dihitung dari pengajuan yang dimulai di tahun ini. Jenis lain ditampilkan sebagai pembanding.</p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
          <button type="button" onClick={() => setYear((value) => value - 1)} className="rounded-lg px-2.5 py-1 text-slate-500 hover:bg-slate-100" aria-label="Tahun sebelumnya">‹</button>
          <span className="w-14 text-center text-sm font-bold tabular-nums text-slate-900">{year}</span>
          <button type="button" onClick={() => setYear((value) => value + 1)} className="rounded-lg px-2.5 py-1 text-slate-500 hover:bg-slate-100" aria-label="Tahun berikutnya">›</button>
        </div>
      </div>

      {error && <p role="alert" className="m-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <dl className="grid gap-3 px-5 pt-5 sm:grid-cols-3 sm:px-6">
        <div className="rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 px-4 py-3 text-white shadow-lg shadow-violet-500/25">
          <dt className="text-xs font-semibold uppercase tracking-wide text-violet-100">PHL disetujui</dt>
          <dd className="mt-0.5 text-2xl font-extrabold tabular-nums">
            {phlApproved?.days ?? 0} <span className="text-sm font-semibold text-violet-100">hari · {phlApproved?.count ?? 0} pengajuan</span>
          </dd>
        </div>
        <div className="rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-100">
          <dt className="text-xs font-semibold uppercase tracking-wide text-amber-700">PHL menunggu</dt>
          <dd className="mt-0.5 text-2xl font-extrabold tabular-nums text-amber-800">
            {phlPending?.days ?? 0} <span className="text-sm font-semibold">hari · {phlPending?.count ?? 0} pengajuan</span>
          </dd>
        </div>
        <div className="rounded-2xl bg-slate-50 px-4 py-3 ring-1 ring-slate-100">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pegawai dengan PHL</dt>
          <dd className="mt-0.5 text-2xl font-extrabold tabular-nums text-slate-900">{phlEmployees} <span className="text-sm font-semibold text-slate-500">orang</span></dd>
        </div>
      </dl>

      <div className="mt-5 overflow-x-auto">
        <table className="ui-table min-w-[760px]">
          <thead>
            <tr className="whitespace-nowrap">
              <th>Pegawai</th>
              <th className="bg-violet-50! text-right text-violet-700!">PHL disetujui</th>
              <th className="text-right">PHL menunggu</th>
              {otherTypes.map((type) => (
                <th key={type.key} className="text-right">{type.label}</th>
              ))}
              <th className="w-10" aria-label="Rincian" />
            </tr>
          </thead>
          <tbody>
            {!shown && !error ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400!">Memuat...</td></tr>
            ) : shown && shown.employees.length === 0 ? (
              <tr><td colSpan={7} className="py-8 text-center text-slate-500!">Belum ada pengajuan di tahun {year}.</td></tr>
            ) : (
              shown?.employees.map((item) => {
                const open = openId === item.employee.id;
                return (
                  <Fragment key={item.employee.id}>
                    <tr className={item.phl.length ? "cursor-pointer" : ""} onClick={() => item.phl.length && setOpenId(open ? null : item.employee.id)}>
                      <td>
                        <span className="block font-semibold text-slate-900">{item.employee.name}</span>
                        <span className="text-xs text-slate-500">{item.employee.department}</span>
                      </td>
                      <td className="bg-violet-50/50 text-right">
                        <TallyCell tally={item.approved.PHL} strong />
                      </td>
                      <td className="text-right">
                        <TallyCell tally={item.pending.PHL} />
                      </td>
                      {otherTypes.map((type) => (
                        <td key={type.key} className="text-right">
                          <TallyCell tally={item.approved[type.key]} />
                        </td>
                      ))}
                      <td className="text-center text-slate-400!">
                        {item.phl.length ? <span aria-hidden>{open ? "▴" : "▾"}</span> : null}
                      </td>
                    </tr>
                    {open && (
                      <tr className="hover:bg-transparent!">
                        <td colSpan={7} className="bg-slate-50/70">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rincian PHL {item.employee.name}</p>
                          <ul className="mt-2 space-y-1.5">
                            {item.phl.map((phl) => (
                              <li key={phl.id} className="flex flex-wrap items-center gap-2 text-sm">
                                <span className={`ui-badge ${statusStyle[phl.status]}`}>{leaveStatuses[phl.status]?.label ?? phl.status}</span>
                                <span className="font-medium text-slate-800">
                                  Libur {formatDate(phl.startDate)}
                                  {phl.endDate !== phl.startDate ? ` – ${formatDate(phl.endDate)}` : ""}
                                </span>
                                {phl.holidayDate && (
                                  <span className="text-slate-500">· pengganti masuk kerja {formatDate(phl.holidayDate)}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <p className="px-5 py-3 text-xs text-slate-400 sm:px-6">Kolom Izin, Sakit, dan Dispensasi menghitung pengajuan yang disetujui. Klik baris untuk melihat tanggal PHL.</p>
    </section>
  );
}

function TallyCell({ tally, strong }: { tally?: Tally; strong?: boolean }) {
  if (!tally) return <span className="text-slate-300">—</span>;
  return (
    <span className="tabular-nums">
      <span className={strong ? "text-base font-extrabold text-violet-700" : "font-bold text-slate-900"}>{tally.days}</span>
      <span className="text-xs text-slate-500"> hari</span>
      <span className="block text-[11px] text-slate-400">{tally.count}× pengajuan</span>
    </span>
  );
}

export interface PhlTotals {
  year: number;
  approved: Tally;
  pending: Tally;
  employees: number;
}

/** Total PHL tahun berjalan untuk admin (null selama dimuat atau kalau bukan admin). */
export function usePhlTotals(enabled: boolean, reloadKey = 0) {
  const [totals, setTotals] = useState<PhlTotals | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const year = new Date().getFullYear();
    void fetch(`/api/leave-requests/summary?year=${year}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: Summary | null) => {
        if (!active || !data) return;
        setTotals({
          year: data.year,
          approved: data.totals.APPROVED?.PHL ?? { count: 0, days: 0 },
          pending: data.totals.PENDING?.PHL ?? { count: 0, days: 0 },
          employees: data.employees.filter((item) => item.approved.PHL || item.pending.PHL).length,
        });
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [enabled, reloadKey]);
  return totals;
}

/** Strip ringkas total PHL di atas halaman Kelola pengajuan. */
export function PhlTotalsStrip({ totals, onOpenDetail }: { totals: PhlTotals | null; onOpenDetail: () => void }) {
  if (!totals) return <div className="mt-6 h-[88px] animate-pulse rounded-3xl bg-slate-100" aria-hidden />;
  return (
    <section className="ui-rise mt-6 grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr]" aria-label={`Total PHL ${totals.year}`}>
      <div className="rounded-3xl bg-gradient-to-br from-violet-600 to-indigo-600 px-5 py-4 text-white shadow-lg shadow-violet-500/25">
        <p className="text-xs font-semibold uppercase tracking-wide text-violet-100">Total PHL disetujui · {totals.year}</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums">
          {totals.approved.days} <span className="text-base font-semibold text-violet-100">hari</span>
        </p>
        <p className="text-xs text-violet-100">{totals.approved.count} pengajuan</p>
      </div>
      <div className="ui-card rounded-3xl px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">PHL menunggu</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums text-slate-900">
          {totals.pending.days} <span className="text-base font-semibold text-slate-500">hari</span>
        </p>
        <p className="text-xs text-slate-500">{totals.pending.count} pengajuan</p>
      </div>
      <button
        type="button"
        onClick={onOpenDetail}
        className="ui-card group rounded-3xl px-5 py-4 text-left transition hover:-translate-y-0.5 hover:shadow-lift"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pegawai dengan PHL</p>
        <p className="mt-1 text-3xl font-extrabold tabular-nums text-slate-900">
          {totals.employees} <span className="text-base font-semibold text-slate-500">orang</span>
        </p>
        <p className="text-xs font-semibold text-violet-700 group-hover:underline">Lihat rincian per pegawai →</p>
      </button>
    </section>
  );
}
