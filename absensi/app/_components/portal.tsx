"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

export interface TodayEntry {
  status: string;
  time: string;
  note: string;
}

export interface EmployeeSession {
  employee: { id: number; name: string; nickname: string; email: string; department: string } | null;
  today?: { masuk: TodayEntry | null; pulang: TodayEntry | null; lainnya: TodayEntry | null };
  /** True kalau yang masuk adalah admin. */
  admin?: boolean;
}

async function readJson<T>(url: string) {
  const response = await fetch(url, { cache: "no-store" }).catch(() => null);
  return (await response?.json().catch(() => null)) as T | null;
}

/** Membaca sesi pegawai dan admin dari server. `session` bernilai null selama dimuat. */
export function useEmployeeSession() {
  const [session, setSession] = useState<EmployeeSession | null>(null);

  const reload = useCallback(async () => {
    const [employeeData, adminData] = await Promise.all([
      readJson<EmployeeSession>("/api/employee/session"),
      readJson<{ admin?: boolean }>("/api/admin/session"),
    ]);
    setSession({
      ...(employeeData?.employee ? employeeData : { employee: null }),
      admin: adminData?.admin === true,
    });
  }, []);

  const logout = useCallback(async () => {
    await Promise.all([
      fetch("/api/employee/session", { method: "DELETE" }).catch(() => null),
      fetch("/api/admin/session", { method: "DELETE" }).catch(() => null),
    ]);
    window.localStorage.removeItem("admin_authenticated");
    setSession({ employee: null, admin: false });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  return { session, reload, logout };
}

const witaDate = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const witaTime = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Tanggal dan jam WITA yang diperbarui tiap 15 detik. Kosong sebelum halaman tampil di browser. */
export function useWitaClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 15_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);
  return now ? { date: witaDate.format(now), time: witaTime.format(now).replace(".", ":") } : null;
}

export function PortalHeader({ session, onLogout }: { session: EmployeeSession | null; onLogout: () => void }) {
  const displayName = session?.employee
    ? session.employee.nickname || session.employee.name
    : session?.admin
      ? "Admin"
      : null;
  return (
    <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/beranda" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <FingerprintIcon className="h-5 w-5" />
          </span>
          <span className="font-semibold tracking-tight text-slate-900">Absensi Digital</span>
        </Link>
        {session === null ? (
          <span className="h-9 w-24 animate-pulse rounded-full bg-slate-100" aria-hidden />
        ) : displayName ? (
          <div className="flex items-center gap-2">
            <span className="hidden max-w-40 truncate text-sm font-medium text-slate-700 sm:block">{displayName}</span>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-full border border-slate-200 px-3.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            >
              Keluar
            </button>
          </div>
        ) : (
          <Link
            href="/"
            className="rounded-full bg-slate-900 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            Masuk
          </Link>
        )}
      </div>
    </header>
  );
}

export function PortalFooter() {
  return (
    <footer className="mx-auto mt-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 py-8 text-sm text-slate-500 sm:px-6">
      <Link href="/nation" className="hover:text-slate-800">Daftar pegawai baru</Link>
      <Link href="/admin/login" className="hover:text-slate-800">Admin</Link>
      <Link href="/privacy" className="hover:text-slate-800">Kebijakan privasi</Link>
    </footer>
  );
}

export function PortalPage({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <PortalHeader session={session} onLogout={() => void logout().then(() => router.replace("/"))} />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>
      <PortalFooter />
    </div>
  );
}

export function ComingSoon({
  title,
  description,
  planned,
  icon,
  tone,
}: {
  title: string;
  description: string;
  planned: string[];
  icon: ReactNode;
  tone: "sky" | "amber";
}) {
  const toneClass = tone === "sky" ? "bg-sky-50 text-sky-600" : "bg-amber-50 text-amber-600";
  return (
    <PortalPage>
      <Link href="/beranda" className="text-sm font-medium text-slate-500 hover:text-slate-800">← Kembali ke beranda</Link>
      <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${toneClass}`}>{icon}</span>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Segera hadir</span>
        </div>
        <p className="mt-3 max-w-2xl text-slate-600">{description}</p>
        <div className="mt-8 border-t border-slate-100 pt-6">
          <p className="text-sm font-semibold text-slate-900">Yang sedang disiapkan</p>
          <ul className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
            {planned.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </PortalPage>
  );
}

type IconProps = { className?: string };
const iconBase = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
  "aria-hidden": true,
};

export function ClockIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function DocumentIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5" />
      <path d="M9.5 13h5M9.5 17h5" />
    </svg>
  );
}

export function RequestIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4V3h6v1" />
      <path d="m9 13 2 2 4-4" />
    </svg>
  );
}

export function FingerprintIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M7 11a5 5 0 0 1 10 0v1.5" />
      <path d="M12 11v3.5a6 6 0 0 1-1.6 4" />
      <path d="M9.5 11.5v2a8 8 0 0 1-1.2 4.3" />
      <path d="M14.5 13.5a10 10 0 0 1-.9 5.5" />
      <path d="M4.5 9a8 8 0 0 1 15 0" />
    </svg>
  );
}

export function ArrowIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
