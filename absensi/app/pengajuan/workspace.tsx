"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { PageHeader, PortalShell, RequestIcon, useEmployeeSession } from "../_components/portal";
import { getAttendanceDateKey } from "../../lib/attendance-calendar";
import {
  leaveDayCount,
  leaveStatuses,
  leaveTypes,
  maxLeaveDays,
  type LeaveStatus,
  type LeaveType,
} from "../../lib/leave-types";
import { shrinkImage } from "../../lib/shrink-image";
import { LeaveSummary } from "./leave-summary";

interface LeaveRequest {
  id: number;
  employee: { id: number; name: string; department: string };
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  holidayDate: string | null;
  reason: string;
  status: LeaveStatus;
  createdBy: string;
  createdAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string;
  attachment: { name: string; mimeType: string | null } | null;
}

interface LeaveData {
  admin: boolean;
  requests: LeaveRequest[];
  counts: Partial<Record<LeaveStatus, number>>;
  employees: { id: number; name: string }[];
}

type Tab = LeaveStatus | "ALL";
type PhlBalance = { remaining: number; pending: number };
type PhlSaldo = PhlBalance & { granted: number; used: number };
const tabs: Tab[] = ["PENDING", "APPROVED", "REJECTED", "ALL"];
const typeKeys = Object.keys(leaveTypes) as LeaveType[];

const typeStyle: Record<LeaveType, string> = {
  IZIN: "bg-sky-50 text-sky-700",
  SAKIT: "bg-rose-50 text-rose-700",
  PHL: "bg-violet-50 text-violet-700",
  DISPENSASI: "bg-teal-50 text-teal-700",
};
const statusStyle: Record<LeaveStatus, string> = {
  PENDING: "bg-amber-50 text-amber-700 ring-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 ring-rose-200",
};

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const stampFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const formatDate = (key: string) => dateFormat.format(new Date(`${key}T00:00:00Z`));
const formatStamp = (iso: string) => `${stampFormat.format(new Date(iso)).replace(".", ":")} WITA`;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Permintaan gagal.");
  return data;
}

export type WorkspaceMode = "kelola" | "buat";

/** Isi halaman /pengajuan/kelola (admin) dan /pengajuan/buat (siapa saja yang sudah masuk). */
export function LeaveWorkspace({ mode }: { mode: WorkspaceMode }) {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  const signedIn = Boolean(session?.employee || session?.admin);

  const [tab, setTab] = useState<Tab>("PENDING");
  const [data, setData] = useState<LeaveData | null>(null);
  const [error, setError] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((key) => key + 1);
  const [phlBalance, setPhlBalance] = useState<Map<number, PhlBalance>>(new Map());

  useEffect(() => {
    if (session && !signedIn) router.replace("/");
    // Halaman kelola khusus admin; pegawai kembali ke pilihan.
    else if (session && mode === "kelola" && !session.admin) router.replace("/pengajuan");
  }, [session, signedIn, mode, router]);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    const run = async () => {
      try {
        const query = tab === "ALL" ? "" : `?status=${tab}`;
        const next = await api<LeaveData>(`/api/leave-requests${query}`);
        if (active) {
          setData(next);
          setError("");
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Gagal memuat pengajuan.");
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [signedIn, tab, reloadKey]);

  // Sisa saldo PHL per pegawai, ditampilkan di kartu PHL saat admin memutuskan.
  const canReview = mode === "kelola" && session?.admin === true;
  useEffect(() => {
    if (!canReview) return;
    let active = true;
    void fetch("/api/phl-balance", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((next: { employees?: { employee: { id: number }; remaining: number; pending: number }[] } | null) => {
        if (active && next?.employees) {
          setPhlBalance(new Map(next.employees.map((row) => [row.employee.id, { remaining: row.remaining, pending: row.pending }])));
        }
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [canReview, reloadKey]);

  if (!signedIn) return <div className="min-h-screen" aria-busy="true" />;

  const isAdmin = data?.admin ?? session?.admin === true;
  // Tombol setujui/tolak hanya di halaman kelola.
  const reviewing = mode === "kelola" && isAdmin;
  const counts = data?.counts ?? {};
  const total = (counts.PENDING ?? 0) + (counts.APPROVED ?? 0) + (counts.REJECTED ?? 0);

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
        <PageHeader
          title={reviewing ? "Kelola pengajuan" : "Buat pengajuan"}
          tone="amber"
          icon={<RequestIcon className="h-7 w-7" />}
          backHref="/pengajuan"
          backLabel="Pengajuan"
          subtitle={
            reviewing
              ? "Periksa lalu setujui atau tolak pengajuan pegawai."
              : isAdmin
                ? "Buatkan pengajuan atas nama pegawai."
                : "Ajukan izin, sakit, PHL, atau dispensasi. Admin akan memeriksa pengajuan Anda."
          }
          actions={
            reviewing && (
              <>
              <Link
                href="/pengajuan/saldo-phl"
                className="ui-btn border border-violet-200 bg-white text-violet-700 shadow-sm hover:bg-violet-50"
              >
                Saldo PHL
              </Link>
              <button
                type="button"
                onClick={() => setShowSummary((shown) => !shown)}
                aria-expanded={showSummary}
                className="ui-btn bg-gradient-to-b from-amber-400 to-amber-500 text-white shadow-lg shadow-amber-500/30 hover:from-amber-500 hover:to-amber-600"
              >
                {showSummary ? "Tutup rekap" : "Lihat semua"}
              </button>
              </>
            )
          }
        />

        {reviewing && showSummary && <LeaveSummary key={reloadKey} />}

        {mode === "buat" && (
          <>
            {notice && (
              <p role="status" className="ui-rise mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                {notice}
              </p>
            )}
            <LeaveForm
              key={formKey}
              admin={isAdmin}
              employees={data?.employees ?? []}
              onCancel={() => router.push("/pengajuan")}
              onCreated={() => {
                setNotice("Pengajuan terkirim dan menunggu persetujuan admin. Lihat statusnya di riwayat di bawah.");
                setFormKey((key) => key + 1);
                setTab("PENDING");
                reload();
              }}
            />
            <h2 className="mt-10 text-lg font-extrabold tracking-tight text-slate-900">
              {isAdmin ? "Pengajuan terbaru" : "Riwayat pengajuan saya"}
            </h2>
          </>
        )}

        <div className={`${mode === "buat" ? "mt-4" : "mt-8"} flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/70 p-1 shadow-soft`} role="tablist">
          {tabs.map((key) => {
            const count = key === "ALL" ? total : counts[key] ?? 0;
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(key)}
                className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {key === "ALL" ? "Semua" : leaveStatuses[key].label}
                <span className={`rounded-full px-1.5 text-xs tabular-nums ${active ? "bg-white/20" : "bg-slate-100"}`}>{count}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
        )}

        <section className="mt-4 space-y-3" aria-live="polite">
          {data === null && !error ? (
            <div className="h-32 animate-pulse rounded-2xl bg-slate-100" aria-hidden />
          ) : data && data.requests.length === 0 ? (
            <p className="rounded-3xl border-2 border-dashed border-slate-200 bg-white/60 px-5 py-14 text-center text-sm font-medium text-slate-500">
              {tab === "PENDING" ? "Tidak ada pengajuan yang menunggu." : "Belum ada pengajuan."}
            </p>
          ) : (
            data?.requests.map((request) => (
              <LeaveCard
                key={request.id}
                request={request}
                admin={reviewing}
                showEmployee={isAdmin}
                phlBalance={reviewing && request.type === "PHL" ? phlBalance.get(request.employee.id) : undefined}
                onChanged={reload}
              />
            ))
          )}
        </section>
    </PortalShell>
  );
}

function LeaveForm({
  admin,
  employees,
  onCancel,
  onCreated,
}: {
  admin: boolean;
  employees: { id: number; name: string }[];
  onCancel: () => void;
  onCreated: () => void;
}) {
  const today = getAttendanceDateKey(new Date());
  const [type, setType] = useState<LeaveType>("IZIN");
  const [employeeId, setEmployeeId] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [holidayDate, setHolidayDate] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const days = startDate && endDate ? leaveDayCount(startDate, endDate) : 0;

  // Saldo PHL: pegawai melihat miliknya, admin melihat milik pegawai yang dipilih.
  const [saldo, setSaldo] = useState<Map<number, PhlSaldo> | null>(null);
  useEffect(() => {
    let active = true;
    void fetch("/api/phl-balance", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((next: { employees?: ({ employee: { id: number } } & PhlSaldo)[] } | null) => {
        if (active && next?.employees) setSaldo(new Map(next.employees.map((row) => [row.employee.id, row])));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);
  const mySaldo = saldo ? (admin ? saldo.get(Number(employeeId)) : saldo.values().next().value) : undefined;
  const saldoName = admin ? employees.find((employee) => employee.id === Number(employeeId))?.name : undefined;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (days < 1) return setError("Tanggal selesai tidak boleh sebelum tanggal mulai.");
    if (days > maxLeaveDays) return setError(`Maksimal ${maxLeaveDays} hari per pengajuan.`);
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("type", type);
    form.set("startDate", startDate);
    form.set("endDate", endDate);
    form.set("reason", reason);
    if (type === "PHL") form.set("holidayDate", holidayDate);
    if (admin) form.set("employeeId", employeeId);
    if (file) form.set("file", await shrinkImage(file));
    try {
      await api("/api/leave-requests", { method: "POST", body: form });
      onCreated();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Gagal mengirim pengajuan.");
      setBusy(false);
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100";

  return (
    <form onSubmit={submit} className="ui-card ui-rise mt-6 p-5 sm:p-7">
      <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Pengajuan baru</h2>

      {admin && (
        <label className="mt-5 block text-sm font-medium text-slate-700">
          Pegawai
          <select required value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className={inputClass}>
            <option value="">Pilih pegawai…</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>{employee.name}</option>
            ))}
          </select>
        </label>
      )}

      <fieldset className="mt-5">
        <legend className="text-sm font-medium text-slate-700">Jenis pengajuan</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {typeKeys.map((key) => (
            <label
              key={key}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition ${
                type === key ? "border-amber-400 bg-amber-50/60 ring-1 ring-amber-300" : "border-slate-200 hover:border-slate-300"
              }`}
            >
              <input
                type="radio"
                name="type"
                value={key}
                checked={type === key}
                onChange={() => setType(key)}
                className="mt-1 accent-amber-500"
              />
              <span>
                <span className="block text-sm font-semibold text-slate-900">{leaveTypes[key].label}</span>
                <span className="block text-xs text-slate-500">{leaveTypes[key].hint}</span>
                {key === "PHL" && (
                  <PhlSaldoInfo
                    saldo={mySaldo}
                    loading={saldo === null}
                    owner={admin ? saldoName : undefined}
                    needsPick={admin && !employeeId}
                    requestedDays={type === "PHL" ? days : 0}
                  />
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">
          {type === "PHL" ? "Tanggal libur pengganti" : "Tanggal mulai"}
          <input
            type="date"
            required
            value={startDate}
            onChange={(event) => {
              setStartDate(event.target.value);
              if (endDate < event.target.value) setEndDate(event.target.value);
            }}
            className={inputClass}
          />
        </label>
        <label className="block text-sm font-medium text-slate-700">
          Tanggal selesai
          <input
            type="date"
            required
            min={startDate}
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      <p className="mt-2 text-xs text-slate-500">{days > 0 ? `${days} hari` : "Periksa tanggal."}</p>

      {type === "PHL" && (
        <label className="mt-4 block text-sm font-medium text-slate-700">
          Tanggal hari libur saat Anda masuk kerja
          <input
            type="date"
            required
            value={holidayDate}
            onChange={(event) => setHolidayDate(event.target.value)}
            className={inputClass}
          />
        </label>
      )}

      <label className="mt-4 block text-sm font-medium text-slate-700">
        Alasan
        <textarea
          required
          minLength={3}
          maxLength={1000}
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={type === "SAKIT" ? "Contoh: demam, istirahat sesuai surat dokter." : "Tulis alasan singkat."}
          className={inputClass}
        />
      </label>

      <label className="mt-4 block text-sm font-medium text-slate-700">
        Lampiran surat <span className="font-normal text-slate-400">(opsional · foto atau PDF, maks 10 MB)</span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="mt-1.5 block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 hover:file:bg-slate-200"
        />
      </label>

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="ui-btn-secondary"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={busy}
          className="ui-btn bg-gradient-to-b from-amber-400 to-amber-500 px-5 text-white shadow-lg shadow-amber-500/30 hover:from-amber-500 hover:to-amber-600"
        >
          {busy ? "Mengirim…" : "Kirim pengajuan"}
        </button>
      </div>
    </form>
  );
}

/** Saldo PHL pribadi di pilihan PHL: sisa besar, rincian kecil. */
function PhlSaldoInfo({
  saldo,
  loading,
  owner,
  needsPick,
  requestedDays,
}: {
  saldo?: PhlSaldo;
  loading: boolean;
  owner?: string;
  needsPick: boolean;
  requestedDays: number;
}) {
  if (needsPick) return <span className="mt-2 block text-xs font-medium text-violet-700">Pilih pegawai untuk melihat saldo PHL-nya.</span>;
  if (loading) return <span className="mt-2 block h-14 animate-pulse rounded-xl bg-violet-50" aria-hidden />;
  if (!saldo) return null;
  const available = saldo.remaining - saldo.pending;
  const short = requestedDays > 0 && requestedDays > available;
  return (
    <span className="mt-2.5 block rounded-xl bg-violet-50 px-3 py-2 ring-1 ring-violet-100">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-violet-600">
          {owner ? `Saldo PHL ${owner}` : "Saldo PHL Anda"}
        </span>
        <span className={`tabular-nums ${saldo.remaining > 0 ? "text-violet-700" : "text-slate-500"}`}>
          <span className="text-xl font-extrabold">{saldo.remaining}</span>
          <span className="text-xs font-semibold"> hari tersisa</span>
        </span>
      </span>
      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
        <span>Dimiliki <b className="tabular-nums">{saldo.granted}</b></span>
        <span>Terpakai <b className="tabular-nums">{saldo.used}</b></span>
        {saldo.pending > 0 && <span className="text-amber-700">Menunggu <b className="tabular-nums">{saldo.pending}</b></span>}
      </span>
      {short && (
        <span className="mt-1.5 block text-[11px] font-semibold text-rose-600">
          {available > 0 ? `Saldo yang bisa dipakai hanya ${available} hari.` : "Saldo PHL belum ada / sudah habis."}{owner ? "" : " Admin tetap akan memeriksa."}
        </span>
      )}
    </span>
  );
}

function LeaveCard({
  request,
  admin,
  showEmployee = admin,
  phlBalance,
  onChanged,
}: {
  request: LeaveRequest;
  /** Boleh menyetujui / menolak / menghapus (admin di halaman kelola). */
  admin: boolean;
  showEmployee?: boolean;
  /** Sisa saldo PHL pegawai ini (hanya untuk admin, kartu PHL). */
  phlBalance?: PhlBalance;
  onChanged: () => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = request.status === "PENDING";

  const act = async (run: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await run();
      onChanged();
    } catch (actError) {
      setError(actError instanceof Error ? actError.message : "Gagal memproses.");
    } finally {
      setBusy(false);
    }
  };

  const decide = (action: "approve" | "reject") =>
    act(() =>
      api("/api/leave-requests", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: request.id, action, note }),
      })
    );

  const remove = () => {
    const question = pending && !admin ? "Batalkan pengajuan ini?" : "Hapus pengajuan ini beserta lampirannya?";
    if (!window.confirm(question)) return;
    void act(() => api(`/api/leave-requests?id=${request.id}`, { method: "DELETE" }));
  };

  const range =
    request.startDate === request.endDate
      ? formatDate(request.startDate)
      : `${formatDate(request.startDate)} – ${formatDate(request.endDate)}`;

  return (
    <article className="ui-card ui-rise p-5 transition hover:shadow-lift sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {showEmployee && (
            <p className="truncate font-semibold text-slate-900">
              {request.employee.name}
              <span className="ml-2 text-sm font-normal text-slate-500">{request.employee.department}</span>
            </p>
          )}
          <div className={`flex flex-wrap items-center gap-2 ${showEmployee ? "mt-1.5" : ""}`}>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${typeStyle[request.type] ?? "bg-slate-100 text-slate-700"}`}>
              {leaveTypes[request.type]?.label ?? request.type}
            </span>
            <span className="text-sm font-medium text-slate-800">{range}</span>
            <span className="text-sm text-slate-500">· {request.days} hari</span>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${statusStyle[request.status]}`}>
          {leaveStatuses[request.status]?.label ?? request.status}
        </span>
      </div>

      {request.holidayDate && (
        <p className="mt-2 text-sm text-violet-700">Pengganti masuk kerja hari libur: {formatDate(request.holidayDate)}</p>
      )}
      {phlBalance && (
        <p
          className={`mt-2 inline-flex flex-wrap items-center gap-x-2 rounded-lg px-2.5 py-1 text-xs font-semibold ${
            pending && request.days > phlBalance.remaining ? "bg-rose-50 text-rose-700" : "bg-violet-50 text-violet-700"
          }`}
        >
          Sisa saldo PHL: {phlBalance.remaining} hari
          {pending && request.days > phlBalance.remaining && <span>· saldo tidak cukup untuk {request.days} hari</span>}
        </p>
      )}
      <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{request.reason}</p>

      {request.attachment && (
        <a
          href={`/api/leave-requests/attachment?id=${request.id}`}
          target="_blank"
          rel="noopener"
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-200"
        >
          📎 Lihat surat <span className="max-w-48 truncate font-normal text-slate-500">{request.attachment.name}</span>
        </a>
      )}

      <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <p>Diajukan oleh {request.createdBy || request.employee.name} · {formatStamp(request.createdAt)}</p>
        {request.reviewedBy && request.reviewedAt && (
          <p className={request.status === "APPROVED" ? "text-emerald-700" : "text-rose-700"}>
            {leaveStatuses[request.status]?.label} oleh <b>{request.reviewedBy}</b> · {formatStamp(request.reviewedAt)}
            {request.reviewNote && <> — “{request.reviewNote}”</>}
          </p>
        )}
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}

      {admin && pending && rejecting && (
        <div className="mt-3">
          <textarea
            autoFocus
            rows={2}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Alasan penolakan (wajib)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
          />
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {(admin || (pending && !showEmployee)) && (
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="mr-auto text-sm font-medium text-slate-400 hover:text-rose-600 disabled:opacity-50"
          >
            {admin ? "Hapus" : "Batalkan"}
          </button>
        )}
        {admin && pending && !rejecting && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => setRejecting(true)}
              className="ui-btn-danger py-2"
            >
              Tolak
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void decide("approve")}
              className="ui-btn-primary py-2"
            >
              Setujui
            </button>
          </>
        )}
        {admin && pending && rejecting && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setRejecting(false);
                setNote("");
              }}
              className="ui-btn-secondary py-2"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={busy || !note.trim()}
              onClick={() => void decide("reject")}
              className="ui-btn bg-rose-600 py-2 text-white hover:bg-rose-700"
            >
              Tolak pengajuan
            </button>
          </>
        )}
      </div>
    </article>
  );
}
