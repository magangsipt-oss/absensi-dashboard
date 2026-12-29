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
  // Hanya orang yang pernah mengajukan PHL, paling banyak di atas.
  const people = (shown?.employees ?? [])
    .filter((item) => item.phl.length > 0)
    .map((item) => ({
      ...item,
      submitted: {
        count: item.phl.length,
        days: (item.approved.PHL?.days ?? 0) + (item.pending.PHL?.days ?? 0) + (item.rejected.PHL?.days ?? 0),
      },
    }))
    .sort((a, b) => b.submitted.days - a.submitted.days || a.employee.name.localeCompare(b.employee.name));

  return (
    <section className="ui-card ui-rise mt-6 overflow-hidden" aria-label="PHL per pegawai">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">PHL per pegawai yang mengajukan</h2>
          <p className="text-sm text-slate-500">Semua pengajuan PHL di tahun {year}, dikelompokkan per orang beserta tanggalnya.</p>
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
          <dt className="text-xs font-semibold uppercase tracking-wide text-violet-100">Orang yang mengajukan PHL</dt>
          <dd className="mt-0.5 text-2xl font-extrabold tabular-nums">
            {people.length} <span className="text-sm font-semibold text-violet-100">orang</span>
          </dd>
        </div>
        <div className="rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-100">
          <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-700">PHL disetujui</dt>
          <dd className="mt-0.5 text-2xl font-extrabold tabular-nums text-emerald-800">
            {phlApproved?.days ?? 0} <span className="text-sm font-semibold">hari · {phlApproved?.count ?? 0} pengajuan</span>
          </dd>
        </div>
        <div className="rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-100">
          <dt className="text-xs font-semibold uppercase tracking-wide text-amber-700">PHL menunggu</dt>
          <dd className="mt-0.5 text-2xl font-extrabold tabular-nums text-amber-800">
            {phlPending?.days ?? 0} <span className="text-sm font-semibold">hari · {phlPending?.count ?? 0} pengajuan</span>
          </dd>
        </div>
      </dl>

      <div className="mt-5 overflow-x-auto">
        <table className="ui-table min-w-[720px]">
          <thead>
            <tr className="whitespace-nowrap">
              <th>Pegawai yang mengajukan</th>
              <th className="bg-violet-50! text-right text-violet-700!">Total PHL</th>
              <th className="text-right">Disetujui</th>
              <th className="text-right">Menunggu</th>
              <th className="text-right">Ditolak</th>
            </tr>
          </thead>
          <tbody>
            {!shown && !error ? (
              <tr><td colSpan={5} className="py-8 text-center text-slate-400!">Memuat...</td></tr>
            ) : people.length === 0 ? (
              <tr><td colSpan={5} className="py-8 text-center text-slate-500!">Belum ada yang mengajukan PHL di tahun {year}.</td></tr>
            ) : (
              people.map((item) => (
                <Fragment key={item.employee.id}>
                  <tr className="hover:bg-transparent!">
                    <td className="border-b-0!">
                      <span className="block font-bold text-slate-900">{item.employee.name}</span>
                      <span className="text-xs text-slate-500">{item.employee.department}</span>
                    </td>
                    <td className="border-b-0! bg-violet-50/50 text-right">
                      <TallyCell tally={item.submitted} strong />
                    </td>
                    <td className="border-b-0! text-right"><TallyCell tally={item.approved.PHL} /></td>
                    <td className="border-b-0! text-right"><TallyCell tally={item.pending.PHL} /></td>
                    <td className="border-b-0! text-right"><TallyCell tally={item.rejected.PHL} /></td>
                  </tr>
                  <tr className="hover:bg-transparent!">
                    <td colSpan={5} className="border-t-0! pt-0!">
                      <ul className="flex flex-wrap gap-2">
                        {item.phl.map((phl) => (
                          <li key={phl.id} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-1.5 text-xs ring-1 ring-slate-100">
                            <span className={`ui-badge ${statusStyle[phl.status]}`}>{leaveStatuses[phl.status]?.label ?? phl.status}</span>
                            <span className="font-semibold text-slate-800">
                              Libur {formatDate(phl.startDate)}
                              {phl.endDate !== phl.startDate ? ` – ${formatDate(phl.endDate)}` : ""}
                            </span>
                            {phl.holidayDate && <span className="text-slate-500">ganti masuk {formatDate(phl.holidayDate)}</span>}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="px-5 py-3 text-xs text-slate-400 sm:px-6">Total PHL = semua hari PHL yang diajukan orang itu (disetujui + menunggu + ditolak).</p>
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
