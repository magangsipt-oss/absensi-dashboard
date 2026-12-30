"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

export interface TodayEntry {
  status: string;
  time: string;
  note: string;
}

export interface EmployeeSession {
  employee: {
    id: number;
    name: string;
    nickname: string;
    email: string;
    department: string;
    nim?: string | null;
    /** True kalau pegawai sudah mengatur password sendiri. */
    hasOwnPassword?: boolean;
    photoUrl?: string | null;
  } | null;
  today?: { masuk: TodayEntry | null; pulang: TodayEntry | null; lainnya: TodayEntry | null };
  /** True kalau yang masuk adalah admin. */
  admin?: boolean;
  /** Nama admin yang sedang masuk. */
  adminName?: string;
  /** Foto profil admin, kalau ada. */
  adminPhotoUrl?: string | null;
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
      readJson<{ admin?: boolean; name?: string; photoUrl?: string | null }>("/api/admin/session"),
    ]);
    setSession({
      ...(employeeData?.employee ? employeeData : { employee: null }),
      admin: adminData?.admin === true,
      adminName: adminData?.admin ? adminData.name : undefined,
      adminPhotoUrl: adminData?.admin ? adminData.photoUrl : null,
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

/** Logo bulat SIPT (Sentra Inovasi & Penelitian Terapan). */
export function SiptLogo({ className = "" }: { className?: string }) {
  return (
    <Image
      src="/brand/sipt-logo.png"
      alt="Logo SIPT"
      width={256}
      height={256}
      unoptimized
      priority
      className={`shrink-0 rounded-full bg-white ${className}`}
    />
  );
}

export function PortalHeader({ session, onLogout }: { session: EmployeeSession | null; onLogout: () => void }) {
  const displayName = session?.employee
    ? session.employee.nickname || session.employee.name
    : session?.admin
      ? session.adminName || "Admin"
      : null;
  const role = session?.employee ? session.employee.department || "Pegawai" : "Admin";
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/60 bg-white/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/beranda" className="group flex items-center gap-3">
          <SiptLogo className="h-10 w-10 shadow-md ring-1 ring-slate-200 transition group-hover:scale-105" />
          <span className="leading-tight">
            <span className="block text-[17px] font-extrabold tracking-tight text-slate-900">SIPTARA</span>
            <span className="hidden text-[11px] font-medium leading-snug text-slate-500 sm:block">
              Sistem Informasi Pengelolaan Terpadu <span className="block lg:inline">Administrasi dan Rekap Aktivitas</span>
            </span>
          </span>
        </Link>
        {session === null ? (
          <span className="h-10 w-32 animate-pulse rounded-full bg-slate-100" aria-hidden />
        ) : displayName ? (
          <div className="flex items-center gap-2 sm:gap-3">
            <UserChip href={session.employee ? "/profil" : "/admin/profil"}>
              <Avatar
                name={displayName}
                photoUrl={session.employee ? session.employee.photoUrl : session.adminPhotoUrl}
                tone={session.employee ? "employee" : "admin"}
                className="h-8 w-8 text-sm"
              />
              <span className="hidden leading-tight sm:block">
                <span className="block max-w-40 truncate text-sm font-semibold text-slate-900">{displayName}</span>
                <span className="block text-[11px] font-medium text-slate-500">{role}</span>
              </span>
            </UserChip>
            <button type="button" onClick={onLogout} className="ui-btn-secondary rounded-full px-3.5 py-2">
              Keluar
            </button>
          </div>
        ) : (
          <Link href="/" className="ui-btn-primary rounded-full px-5 py-2">
            Masuk
          </Link>
        )}
      </div>
    </header>
  );
}

export function PortalFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200/60">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6">
        <p>
          <span className="font-semibold text-slate-700">SIPTARA</span> · Sistem Informasi Pengelolaan Terpadu Administrasi dan Rekap Aktivitas
        </p>
        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          <Link href="/privacy" className="transition hover:text-emerald-700">Kebijakan privasi</Link>
        </nav>
      </div>
    </footer>
  );
}

/** Kerangka halaman portal: header, isi, footer. */
export function PortalShell({
  session,
  onLogout,
  children,
}: {
  session: EmployeeSession | null;
  onLogout: () => void;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col text-slate-800">
      <PortalHeader session={session} onLogout={onLogout} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <PortalFooter />
    </div>
  );
}

export function PortalPage({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
      {children}
    </PortalShell>
  );
}

const toneClasses = {
  emerald: "from-emerald-500 to-teal-500 shadow-emerald-500/30",
  sky: "from-sky-500 to-indigo-500 shadow-sky-500/30",
  amber: "from-amber-400 to-orange-500 shadow-amber-500/30",
  slate: "from-slate-700 to-slate-900 shadow-slate-900/20",
  violet: "from-violet-600 to-indigo-600 shadow-violet-500/30",
};

/** Judul halaman: tautan kembali, ikon berwarna, judul, keterangan, dan tombol aksi di kanan. */
export function PageHeader({
  title,
  subtitle,
  icon,
  tone = "emerald",
  actions,
  back = true,
  backHref = "/beranda",
  backLabel = "Beranda",
}: {
  title: string;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: keyof typeof toneClasses;
  actions?: ReactNode;
  back?: boolean;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <div className="ui-rise">
      {back && (
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 -ml-2 text-sm font-medium text-slate-500 transition hover:bg-white hover:text-slate-900"
        >
          <ArrowIcon className="h-4 w-4 rotate-180" />
          {backLabel}
        </Link>
      )}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <span
            className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${toneClasses[tone]}`}
          >
            {icon}
          </span>
          <div>
            <h1 className="ui-title">{title}</h1>
            {subtitle && <p className="mt-1 text-[15px] text-slate-500">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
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

export function UserPlusIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M18.5 8v6M15.5 11h6" />
    </svg>
  );
}

export function ShieldIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

/** Bulatan foto profil, atau huruf depan nama kalau belum ada foto. */
export function Avatar({
  name,
  photoUrl,
  tone = "admin",
  className = "h-10 w-10 text-base",
}: {
  name: string;
  photoUrl?: string | null;
  tone?: "admin" | "employee";
  className?: string;
}) {
  if (photoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- foto dari API privat, bukan aset statis
    return <img src={photoUrl} alt="" className={`shrink-0 rounded-full object-cover ring-2 ring-white ${className}`} />;
  }
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-bold ${
        tone === "employee" ? "bg-emerald-100 text-emerald-700" : "bg-slate-900 text-white"
      } ${className}`}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function UserChip({ href, children }: { href?: string; children: ReactNode }) {
  const className = "flex items-center gap-2.5 rounded-full border border-slate-200/80 bg-white/80 py-1 pl-1 pr-1 sm:pr-4";
  return href ? (
    <Link href={href} title="Profil saya" className={`${className} transition hover:border-emerald-300 hover:bg-white`}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

export function CameraIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-8Z" />
      <circle cx="12" cy="12.5" r="3.5" />
    </svg>
  );
}

export function MailIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

export function KeyIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <circle cx="8" cy="14" r="4" />
      <path d="m11 11 8-8M16 6l2 2M14 8l2 2" />
    </svg>
  );
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17" />
      <path d="M12 13v4M10 15h4" />
    </svg>
  );
}
