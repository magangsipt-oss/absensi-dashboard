"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ClockIcon } from "../_components/portal";

interface AttendanceRecord {
  id: number;
  employeeId?: number | null;
  name: string;
  time: string;
  status: string;
  note: string;
  checkedAt: string;
}

interface FingerprintVerificationLog {
  id: number;
  employeeId?: number | null;
  deviceId?: string | null;
  templateId: number;
  status: string;
  note?: string | null;
  verifiedAt: string;
}

interface Employee {
  id: number;
  name: string;
}

interface AnnualDay {
  date: string;
  totalScans: number;
  hadir: number;
  terlambat: number;
  pulang: number;
  izin: number;
  alpha: number;
  attendees: Array<{ name: string; status: string }>;
  absentEmployees: string[];
}

interface AttendanceState {
  today: string;
  records: AttendanceRecord[];
  employees: Employee[];
  verificationLogs?: FingerprintVerificationLog[];
  annualSummary?: { workdays: AnnualDay[] };
}

const jakartaDate = (value: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar" }).format(new Date(value));

const displayDate = (value: string) =>
  new Date(`${value}T00:00:00Z`).toLocaleDateString("id-ID", { timeZone: "Asia/Makassar",
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

export default function DailySummaryPage() {
  const router = useRouter();
  const [date, setDate] = useState("");
  const [attendance, setAttendance] = useState<AttendanceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const requestedDate = new URLSearchParams(window.location.search).get("date")
      || new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Makassar" }).format(new Date());
    if (window.localStorage.getItem("admin_authenticated") !== "true") {
      router.push("/");
      return;
    }
    fetch("/api/attendance")
      .then(async (response) => {
        if (!response.ok) throw new Error("Gagal memuat rekap harian");
        return response.json();
      })
      .then((data) => {
        setDate(requestedDate);
        setAttendance(data);
      })
      .catch((reason: unknown) => {
        setDate(requestedDate);
        setError(reason instanceof Error ? reason.message : "Gagal memuat data");
      })
      .finally(() => setLoading(false));
  }, [router]);

  const day = attendance?.annualSummary?.workdays.find((item) => item.date === date);
  const records = useMemo(
    () => attendance?.records.filter((record) => jakartaDate(record.checkedAt) === date) ?? [],
    [attendance?.records, date],
  );
  const verificationLogs = useMemo(
    () => attendance?.verificationLogs?.filter((log) => jakartaDate(log.verifiedAt) === date) ?? [],
    [attendance?.verificationLogs, date],
  );
  const rows = useMemo(() => (attendance?.employees ?? []).map((employee) => {
    const employeeRecords = records.filter((record) => record.employeeId === employee.id || (!record.employeeId && record.name === employee.name));
    const arrival = employeeRecords.find((record) => record.status === "Hadir" || record.status === "Terlambat");
    const departure = employeeRecords.find((record) => record.status === "Pulang");
    const manual = employeeRecords.find((record) => record.status === "Izin" || record.status === "Alpha");
    const summaryPerson = day?.attendees.find((person) => person.name === employee.name);
    return { employee, arrival, departure, manual, summaryPerson };
  }), [attendance?.employees, day?.attendees, records]);

  return (
    <main className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="ui-card ui-rise relative flex flex-col justify-between gap-4 overflow-hidden p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-gradient-to-br from-emerald-200/50 to-teal-100/20 blur-2xl" aria-hidden />
          <div className="relative flex items-center gap-4">
            <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow sm:flex">
              <ClockIcon className="h-7 w-7" />
            </span>
            <div>
              <p className="ui-eyebrow">Rekap harian</p>
              <h1 className="ui-title mt-1">{date ? displayDate(date) : "Memuat tanggal..."}</h1>
            </div>
          </div>
          <button type="button" onClick={() => window.close()} className="ui-btn-secondary relative">Tutup tab</button>
        </header>

        {loading && (
          <section className="ui-card flex items-center gap-2 p-6 text-sm text-slate-500">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
            Memuat rekap...
          </section>
        )}
        {error && <section className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-medium text-rose-700">{error}</section>}
        {!loading && !error && (
          <>
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
              {[
                ["Masuk", (day?.hadir ?? 0) + (day?.terlambat ?? 0), "text-emerald-700", "bg-emerald-500"],
                ["Keluar", day?.pulang ?? 0, "text-sky-700", "bg-sky-500"],
                ["Hadir", day?.hadir ?? 0, "text-emerald-700", "bg-emerald-500"],
                ["Terlambat", day?.terlambat ?? 0, "text-amber-700", "bg-amber-500"],
                ["Izin", day?.izin ?? 0, "text-blue-700", "bg-blue-500"],
              ].map(([label, value, color, dot], index) => (
                <div key={String(label)} className="ui-card ui-rise p-4 sm:p-5" style={{ animationDelay: `${60 + index * 40}ms` }}>
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-500">
                    <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
                    {label}
                  </p>
                  <p className={`mt-2 font-mono text-3xl font-bold ${color}`}>{value}</p>
                </div>
              ))}
            </section>

            <section className="ui-card overflow-hidden">
              <div className="flex items-center justify-between gap-3 p-6 pb-5">
                <div>
                  <p className="ui-eyebrow">Rekap absensi</p>
                  <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">Masuk dan keluar pegawai</h2>
                </div>
                <span className="ui-badge bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"><span className="font-mono">{day?.totalScans ?? 0}</span> scan</span>
              </div>
              <div className="overflow-x-auto border-t border-slate-100">
                <table className="ui-table min-w-[640px]">
                  <thead>
                    <tr>{["No", "Nama", "ID", "Masuk", "Pulang", "Keterangan"].map((title) => <th key={title}>{title}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={row.employee.id}>
                        <td className="font-mono text-xs text-slate-400!">{index + 1}</td>
                        <td className="font-semibold text-slate-900!">{row.employee.name}</td>
                        <td className="font-mono text-slate-500!">{row.employee.id}</td>
                        <td className={`font-mono ${row.arrival ? "font-semibold text-emerald-700!" : "text-slate-400!"}`}>{row.arrival?.time || "-"}</td>
                        <td className={`font-mono ${row.departure ? "font-semibold text-sky-700!" : "text-slate-400!"}`}>{row.departure?.time || "-"}</td>
                        <td className="text-slate-600!">{row.manual?.status || row.summaryPerson?.status || "-"}{row.manual?.note && row.manual.note !== "-" ? `: ${row.manual.note}` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="ui-card overflow-hidden">
              <div className="p-6 pb-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="ui-eyebrow">Riwayat verifikasi</p>
                    <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">Log fingerprint hari ini</h2>
                  </div>
                  <span className="ui-badge bg-slate-100 text-slate-700"><span className="font-mono">{verificationLogs.length}</span> log</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">Log yang memiliki nama pegawai dapat membantu mencocokkan Template ID dengan pegawai. Log tanpa pegawai belum membuktikan siapa pemilik ID tersebut.</p>
              </div>
              <div className="overflow-x-auto border-t border-slate-100">
                <table className="ui-table min-w-[720px]">
                  <thead>
                    <tr>
                      {["Waktu", "Nama pegawai", "Template ID", "Perangkat", "Status", "Catatan"].map((title) => <th key={title}>{title}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {verificationLogs.length ? verificationLogs.map((log) => {
                      const employee = log.employeeId ? attendance?.employees.find((item) => item.id === log.employeeId) : null;
                      return (
                        <tr key={log.id}>
                          <td className="whitespace-nowrap font-mono">{new Date(log.verifiedAt).toLocaleTimeString("id-ID", { timeZone: "Asia/Makassar", hour: "2-digit", minute: "2-digit" })}</td>
                          <td className={employee ? "font-semibold text-slate-900!" : "italic text-slate-400!"}>{employee?.name || "Belum terhubung ke pegawai"}</td>
                          <td>
                            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-slate-100 px-2 font-mono text-xs font-bold text-slate-800">{log.templateId}</span>
                          </td>
                          <td className="font-mono text-xs">{log.deviceId || "-"}</td>
                          <td><span className="ui-badge bg-slate-100 text-slate-700">{log.status}</span></td>
                          <td className="text-slate-500!">{log.note || "-"}</td>
                        </tr>
                      );
                    }) : (
                      <tr><td colSpan={6} className="py-10 text-center text-slate-500!">Tidak ada log fingerprint pada tanggal ini.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
