"use client";

import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useState, type FormEvent } from "react";
import { CalendarIcon, PageHeader, PortalShell, useEmployeeSession } from "../../_components/portal";
import { getAttendanceDateKey } from "../../../lib/attendance-calendar";
import { maxLeaveDays } from "../../../lib/leave-types";

interface Credit {
  id: number;
  days: number;
  workDate: string | null;
  note: string;
  createdBy: string;
  createdAt: string;
}

interface BalanceRow {
  employee: { id: number; name: string; department: string; nim: string | null };
  granted: number;
  used: number;
  pending: number;
  remaining: number;
  credits: Credit[];
}

interface BalanceData {
  employees: BalanceRow[];
  totals: { granted: number; used: number; pending: number; remaining: number };
}

const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
const stampFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "short", year: "numeric" });
const formatDate = (key: string) => dateFormat.format(new Date(`${key}T00:00:00Z`));

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Permintaan gagal.");
  return data;
}

/** Admin: lihat dan tambah saldo PHL yang dimiliki tiap pegawai. */
export default function PhlBalancePage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  const isAdmin = session?.admin === true;

  const [data, setData] = useState<BalanceData | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [adding, setAdding] = useState<number | "pick" | null>(null);
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!session) return;
    if (!session.admin) router.replace(session.employee ? "/pengajuan" : "/");
  }, [session, router]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    api<BalanceData>("/api/phl-balance")
      .then((next) => {
        if (!active) return;
        setData(next);
        setError("");
      })
      .catch((loadError) => active && setError(loadError instanceof Error ? loadError.message : "Gagal memuat jumlah PHL."));
    return () => {
      active = false;
    };
  }, [isAdmin, reloadKey]);

  const rows = useMemo(() => {
    const text = query.trim().toLowerCase();
    const list = data?.employees ?? [];
    return text
      ? list.filter((row) => `${row.employee.name} ${row.employee.department} ${row.employee.nim ?? ""}`.toLowerCase().includes(text))
      : list;
  }, [data, query]);

  if (!isAdmin) return <div className="min-h-screen" aria-busy="true" />;

  const totals = data?.totals;
  const removeCredit = async (credit: Credit, name: string) => {
    if (!window.confirm(`Hapus tambahan ${credit.days} hari PHL milik ${name}?`)) return;
    try {
      await api(`/api/phl-balance?id=${credit.id}`, { method: "DELETE" });
      setNotice(`Tambahan ${credit.days} hari PHL ${name} dihapus.`);
      setReloadKey((key) => key + 1);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Gagal menghapus.");
    }
  };

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
      <PageHeader
        title="Jumlah PHL"
        tone="violet"
        icon={<CalendarIcon className="h-7 w-7" />}
        backHref="/pengajuan/kelola"
        backLabel="Kelola pengajuan"
        subtitle="Tambahkan dan lihat jumlah PHL yang dimiliki setiap pegawai. Khusus admin."
        actions={
          <button
            type="button"
            onClick={() => setAdding("pick")}
            className="ui-btn bg-gradient-to-b from-violet-500 to-violet-600 text-white shadow-lg shadow-violet-500/30 hover:from-violet-600 hover:to-violet-700"
          >
            + Tambah jumlah PHL
          </button>
        }
      />

      {notice && (
        <p role="status" className="ui-rise mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {notice}
        </p>
      )}
      {error && <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <dl className="ui-rise mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="PHL dimiliki" value={totals?.granted} tone="violet" hint="Total PHL yang ditambahkan" />
        <Tile label="Terpakai" value={totals?.used} tone="emerald" hint="PHL yang sudah disetujui" />
        <Tile label="Menunggu" value={totals?.pending} tone="amber" hint="PHL yang belum diputuskan" />
        <Tile label="Sisa PHL" value={totals?.remaining} tone="slate" hint="Dimiliki − terpakai" />
      </dl>

      <section className="ui-card ui-rise mt-6 overflow-hidden" aria-label="Jumlah PHL per pegawai">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Jumlah PHL per pegawai</h2>
            <p className="text-sm text-slate-500">Klik nama untuk melihat riwayat tambahan PHL.</p>
          </div>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama, NIM, divisi…"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100 sm:w-64"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="ui-table min-w-[760px]">
            <thead>
              <tr className="whitespace-nowrap">
                <th>Pegawai</th>
                <th className="text-right">Dimiliki</th>
                <th className="text-right">Terpakai</th>
                <th className="text-right">Menunggu</th>
                <th className="bg-violet-50! text-right text-violet-700!">Sisa</th>
                <th className="text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {!data && !error ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-400!">Memuat...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500!">{query ? "Tidak ada pegawai yang cocok." : "Belum ada pegawai."}</td></tr>
              ) : (
                rows.map((row) => {
                  const open = openId === row.employee.id;
                  return (
                    <Fragment key={row.employee.id}>
                      <tr>
                        <td>
                          <button
                            type="button"
                            onClick={() => setOpenId(open ? null : row.employee.id)}
                            aria-expanded={open}
                            className="group text-left"
                          >
                            <span className="flex items-center gap-1.5 font-bold text-slate-900 group-hover:text-violet-700">
                              <span className={`text-xs text-slate-400 transition ${open ? "rotate-90" : ""}`} aria-hidden>▶</span>
                              {row.employee.name}
                            </span>
                            <span className="ml-4 text-xs text-slate-500">
                              {row.employee.nim ? `${row.employee.nim} · ` : ""}
                              {row.employee.department}
                            </span>
                          </button>
                        </td>
                        <td className="text-right"><Days value={row.granted} /></td>
                        <td className="text-right"><Days value={row.used} /></td>
                        <td className="text-right"><Days value={row.pending} muted /></td>
                        <td className="bg-violet-50/50 text-right">
                          <span className={`text-base font-extrabold tabular-nums ${row.remaining < 0 ? "text-rose-600" : row.remaining > 0 ? "text-violet-700" : "text-slate-400"}`}>
                            {row.remaining}
                          </span>
                          <span className="text-xs text-slate-500"> hari</span>
                          {row.remaining < 0 && <span className="block text-[11px] font-semibold text-rose-600">melebihi jumlah PHL</span>}
                          {row.remaining >= 0 && row.pending > row.remaining && (
                            <span className="block text-[11px] font-semibold text-amber-600">pengajuan &gt; sisa</span>
                          )}
                        </td>
                        <td className="text-right">
                          <button
                            type="button"
                            onClick={() => setAdding(row.employee.id)}
                            className="rounded-lg bg-violet-50 px-3 py-1.5 text-sm font-semibold text-violet-700 transition hover:bg-violet-100"
                          >
                            + Tambah
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="hover:bg-transparent!">
                          <td colSpan={6} className="bg-slate-50/60">
                            {row.credits.length === 0 ? (
                              <p className="py-1 text-sm text-slate-500">Belum ada tambahan PHL untuk {row.employee.name}.</p>
                            ) : (
                              <ul className="space-y-2">
                                {row.credits.map((credit) => (
                                  <li key={credit.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white px-3.5 py-2.5 text-sm ring-1 ring-slate-100">
                                    <span className="ui-badge bg-violet-50 text-violet-700">+{credit.days} hari</span>
                                    {credit.workDate && <span className="font-medium text-slate-800">Masuk {formatDate(credit.workDate)}</span>}
                                    {credit.note && <span className="text-slate-600">“{credit.note}”</span>}
                                    <span className="text-xs text-slate-400">
                                      oleh {credit.createdBy || "-"} · {stampFormat.format(new Date(credit.createdAt))}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void removeCredit(credit, row.employee.name)}
                                      className="ml-auto text-xs font-medium text-slate-400 hover:text-rose-600"
                                    >
                                      Hapus
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            )}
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
        <p className="px-5 py-3 text-xs text-slate-400 sm:px-6">
          Sisa = PHL dimiliki − PHL yang sudah disetujui. Pengajuan PHL yang masih menunggu belum mengurangi sisa.
        </p>
      </section>

      {adding !== null && data && (
        <AddCreditDialog
          employees={data.employees.map((row) => row.employee)}
          initialEmployeeId={adding === "pick" ? null : adding}
          onClose={() => setAdding(null)}
          onSaved={(message, employeeId) => {
            setAdding(null);
            setNotice(message);
            setOpenId(employeeId);
            setReloadKey((key) => key + 1);
          }}
        />
      )}
    </PortalShell>
  );
}

const tileTones = {
  violet: "bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-lg shadow-violet-500/25",
  emerald: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100",
  amber: "bg-amber-50 text-amber-800 ring-1 ring-amber-100",
  slate: "bg-white text-slate-900 ring-1 ring-slate-200",
};

function Tile({ label, value, tone, hint }: { label: string; value?: number; tone: keyof typeof tileTones; hint: string }) {
  const dark = tone === "violet";
  return (
    <div className={`rounded-2xl px-4 py-3 ${tileTones[tone]}`}>
      <dt className={`text-xs font-semibold uppercase tracking-wide ${dark ? "text-violet-100" : "opacity-80"}`}>{label}</dt>
      <dd className="mt-0.5 text-2xl font-extrabold tabular-nums">
        {value ?? "–"} <span className="text-sm font-semibold">hari</span>
      </dd>
      <dd className={`text-xs ${dark ? "text-violet-100" : "opacity-70"}`}>{hint}</dd>
    </div>
  );
}

function Days({ value, muted }: { value: number; muted?: boolean }) {
  if (!value) return <span className="text-slate-300">0</span>;
  return (
    <span className="tabular-nums">
      <span className={muted ? "font-bold text-amber-700" : "font-bold text-slate-900"}>{value}</span>
      <span className="text-xs text-slate-500"> hari</span>
    </span>
  );
}

function AddCreditDialog({
  employees,
  initialEmployeeId,
  onClose,
  onSaved,
}: {
  employees: BalanceRow["employee"][];
  initialEmployeeId: number | null;
  onClose: () => void;
  onSaved: (message: string, employeeId: number) => void;
}) {
  const [employeeId, setEmployeeId] = useState(initialEmployeeId ? String(initialEmployeeId) : "");
  const [days, setDays] = useState("1");
  const [workDate, setWorkDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const today = getAttendanceDateKey(new Date());

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/phl-balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employeeId: Number(employeeId), days: Number(days), workDate, note }),
      });
      const name = employees.find((employee) => employee.id === Number(employeeId))?.name ?? "pegawai";
      onSaved(`Jumlah PHL ${name} bertambah ${days} hari.`, Number(employeeId));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Gagal menyimpan.");
      setBusy(false);
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-100";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center" onClick={() => !busy && onClose()}>
      <form
        onSubmit={submit}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-phl-title"
        className="ui-card ui-rise w-full max-w-md p-6"
      >
        <h2 id="add-phl-title" className="text-lg font-extrabold tracking-tight text-slate-900">Tambah jumlah PHL</h2>
        <p className="mt-1 text-sm text-slate-500">Misalnya karena pegawai masuk kerja di hari libur.</p>

        <label className="mt-5 block text-sm font-medium text-slate-700">
          Pegawai
          <select required autoFocus={!initialEmployeeId} value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className={inputClass}>
            <option value="">Pilih pegawai…</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>{employee.name}</option>
            ))}
          </select>
        </label>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-700">
            Jumlah hari
            <input
              required
              autoFocus={Boolean(initialEmployeeId)}
              type="number"
              min={1}
              max={maxLeaveDays}
              step={1}
              value={days}
              onChange={(event) => setDays(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Masuk di hari libur <span className="font-normal text-slate-400">(opsional)</span>
            <input type="date" max={today} value={workDate} onChange={(event) => setWorkDate(event.target.value)} className={inputClass} />
          </label>
        </div>

        <label className="mt-4 block text-sm font-medium text-slate-700">
          Keterangan <span className="font-normal text-slate-400">(opsional)</span>
          <input
            maxLength={300}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Contoh: Jaga acara wisuda hari Minggu"
            className={inputClass}
          />
        </label>

        {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p>}

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" disabled={busy} onClick={onClose} className="ui-btn-secondary">Batal</button>
          <button type="submit" disabled={busy || !employeeId} className="ui-btn bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50">
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
      </form>
    </div>
  );
}
