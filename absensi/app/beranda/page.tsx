"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowIcon,
  Avatar,
  ClockIcon,
  DocumentIcon,
  FingerprintIcon,
  PortalShell,
  RequestIcon,
  ShieldIcon,
  useEmployeeSession,
  useWitaClock,
  type EmployeeSession,
  type TodayEntry,
} from "../_components/portal";
import { ActivityPanel } from "./activity-panel";

const schedule = [
  { label: "Hadir", time: "01:00–08:19", tile: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  { label: "Terlambat", time: "08:20–09:30", tile: "bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  { label: "Pulang", time: "16:50–19:00", tile: "bg-sky-50 text-sky-700", dot: "bg-sky-500" },
];

export default function DashboardPage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  const clock = useWitaClock();
  const employee = session?.employee;
  const isAdmin = !employee && session?.admin === true;
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (session && !session.employee && !session.admin) router.replace("/");
  }, [session, router]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void fetch("/api/leave-requests?status=PENDING", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { counts?: Record<string, number> } | null) => {
        if (active) setPendingCount(data?.counts?.PENDING ?? 0);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (!employee && !isAdmin) {
    return <div className="min-h-screen" aria-busy="true" />;
  }

  const name = employee ? employee.nickname || employee.name : session?.adminName || "Admin";

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
      <section className="ui-rise relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-sipt-navy via-[#0a2a63] to-sipt-blue px-6 py-8 text-white shadow-lift sm:px-10 sm:py-10">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]" />
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-sipt-red/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-sipt-green/30 blur-3xl" />
        <FingerprintIcon className="pointer-events-none absolute -bottom-14 right-6 hidden h-64 w-64 text-white/[0.07] sm:block" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="h-5 text-sm font-medium text-blue-100">
              {clock ? <span className="capitalize">{clock.date}</span> : null}
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {greeting(clock?.time)}, {name}
            </h1>
            <p className="mt-2 max-w-lg text-blue-50/90">
              {isAdmin
                ? pendingCount
                  ? `Ada ${pendingCount} pengajuan menunggu keputusan Anda.`
                  : "Semua pengajuan sudah diputuskan. Pilih menu untuk mulai."
                : "Pilih menu di bawah untuk mulai."}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-5 py-3 text-right ring-1 ring-white/20 backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-100">Waktu WITA</p>
            <p className="mt-0.5 h-10 text-4xl font-extrabold tabular-nums tracking-tight">{clock?.time ?? ""}</p>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-5 md:grid-cols-3" aria-label="Menu utama">
        {employee ? (
          <MenuCard
            href="/absen"
            icon={<ClockIcon className="h-6 w-6" />}
            tone="emerald"
            title="Absen"
            description="Status kehadiran Anda hari ini dan riwayat bulan ini."
            cta="Lihat riwayat"
            delay={60}
          >
            <AttendanceSummary session={session} />
          </MenuCard>
        ) : (
          <MenuCard
            href="/admin"
            icon={<ClockIcon className="h-6 w-6" />}
            tone="emerald"
            title="Absen"
            description="Pantau dan kelola absensi semua pegawai, rekap, dan sidik jari."
            cta="Buka dashboard absensi"
            delay={60}
          />
        )}

        <MenuCard
          href="/dokumen"
          icon={<DocumentIcon className="h-6 w-6" />}
          tone="sky"
          title="Surat / Doc"
          description="Catat pengeluaran dan simpan foto nota, terpisah per project."
          cta="Buka keuangan"
          locked={!isAdmin}
          delay={120}
        />

        <MenuCard
          href="/pengajuan"
          icon={<RequestIcon className="h-6 w-6" />}
          tone="amber"
          title="Pengajuan"
          description={
            isAdmin
              ? "Setujui atau tolak pengajuan izin, sakit, PHL, dan dispensasi."
              : "Ajukan izin, sakit, PHL, atau dispensasi dan pantau persetujuannya."
          }
          cta={isAdmin ? "Periksa pengajuan" : "Buka pengajuan"}
          badge={pendingCount ? `${pendingCount} menunggu` : undefined}
          delay={180}
        />
      </section>

      <div className={`mt-5 grid gap-5 ${isAdmin ? "xl:grid-cols-[1.3fr_1fr]" : ""}`}>
        {isAdmin && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              href="/admin/profil"
              className="ui-card ui-rise group flex items-center gap-4 px-5 py-4 transition hover:-translate-y-0.5 hover:shadow-lift"
              style={{ animationDelay: "200ms" }}
            >
              <Avatar name={name} photoUrl={session?.adminPhotoUrl} className="h-11 w-11 text-base" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-slate-900">Profil saya</span>
                <span className="block text-sm text-slate-500">Foto, email laporan, dan password.</span>
              </span>
              <ArrowIcon className="h-5 w-5 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700" />
            </Link>
            <Link
              href="/admin/akun"
              className="ui-card ui-rise group flex items-center gap-4 px-5 py-4 transition hover:-translate-y-0.5 hover:shadow-lift"
              style={{ animationDelay: "220ms" }}
            >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 text-white shadow-md">
              <ShieldIcon className="h-5 w-5" />
            </span>
            <span className="flex-1">
              <span className="block font-bold text-slate-900">Akun admin</span>
              <span className="block text-sm text-slate-500">Tambah atau hapus admin.</span>
            </span>
            <ArrowIcon className="h-5 w-5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700" />
            </Link>
          </div>
        )}

        <section className="ui-card ui-rise px-5 py-4" style={{ animationDelay: "260ms" }}>
          <p className="text-sm font-bold text-slate-900">Jadwal absen sidik jari <span className="font-medium text-slate-400">· WITA</span></p>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            {schedule.map((item) => (
              <div key={item.label} className={`rounded-xl px-2.5 py-2 sm:px-3 ${item.tile}`}>
                <dt className="flex items-center gap-1.5 text-xs font-semibold">
                  <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} aria-hidden />
                  {item.label}
                </dt>
                <dd className="mt-0.5 whitespace-nowrap text-[13px] font-bold tabular-nums text-slate-900 sm:text-sm">{item.time}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {isAdmin && <ActivityPanel />}
    </PortalShell>
  );
}

function greeting(time?: string) {
  const hour = time ? Number(time.slice(0, 2)) : NaN;
  if (Number.isNaN(hour)) return "Halo";
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

const toneStyle = {
  emerald: { tile: "from-emerald-500 to-teal-500 shadow-emerald-500/30", bar: "from-emerald-400 to-teal-400", cta: "text-emerald-700" },
  sky: { tile: "from-sky-500 to-indigo-500 shadow-sky-500/30", bar: "from-sky-400 to-indigo-400", cta: "text-sky-700" },
  amber: { tile: "from-amber-400 to-orange-500 shadow-amber-500/30", bar: "from-amber-300 to-orange-400", cta: "text-amber-700" },
};

function MenuCard({
  href,
  icon,
  tone,
  title,
  description,
  cta,
  badge,
  locked = false,
  delay = 0,
  children,
}: {
  href: string;
  icon: ReactNode;
  tone: keyof typeof toneStyle;
  title: string;
  description: string;
  cta: string;
  badge?: string;
  /** Khusus admin: kartu tampil redup dan tidak bisa diklik. */
  locked?: boolean;
  delay?: number;
  children?: ReactNode;
}) {
  const style = toneStyle[tone];
  if (locked) {
    return (
      <div
        aria-disabled="true"
        style={{ animationDelay: `${delay}ms` }}
        className="ui-card ui-rise relative flex flex-col overflow-hidden p-6 opacity-60"
      >
        <div className="flex items-start justify-between gap-3">
          <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${style.tile}`}>
            {icon}
          </span>
          <span className="ui-badge bg-slate-100 text-slate-500">🔒 Khusus admin</span>
        </div>
        <h2 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{description}</p>
        <span className="mt-auto pt-6 text-sm font-bold text-slate-400">Hanya bisa dibuka admin</span>
      </div>
    );
  }
  return (
    <Link
      href={href}
      style={{ animationDelay: `${delay}ms` }}
      className="ui-card ui-rise group relative flex flex-col overflow-hidden p-6 transition duration-300 hover:-translate-y-1 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
    >
      <span aria-hidden className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r opacity-0 transition group-hover:opacity-100 ${style.bar}`} />
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${style.tile}`}>
          {icon}
        </span>
        {badge && (
          <span className="ui-badge bg-amber-100 text-amber-800 ring-1 ring-amber-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" aria-hidden />
            {badge}
          </span>
        )}
      </div>
      <h2 className="mt-5 text-xl font-extrabold tracking-tight text-slate-900">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{description}</p>
      {children && <div className="mt-5">{children}</div>}
      <span className={`mt-auto flex items-center gap-1.5 pt-6 text-sm font-bold ${style.cta}`}>
        {cta}
        <ArrowIcon className="h-4 w-4 transition group-hover:translate-x-1" />
      </span>
    </Link>
  );
}

function AttendanceSummary({ session }: { session: EmployeeSession | null }) {
  if (session === null) {
    return <div className="h-[76px] animate-pulse rounded-2xl bg-slate-100" aria-hidden />;
  }
  if (!session.employee || !session.today) {
    return (
      <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Masuk sebagai pegawai untuk melihat jam masuk dan pulang Anda.
      </p>
    );
  }
  const { masuk, pulang, lainnya } = session.today;
  if (lainnya) {
    return (
      <div className="rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-800 ring-1 ring-blue-100">
        Hari ini tercatat <b>{lainnya.note && lainnya.note !== "-" ? lainnya.note : lainnya.status}</b>.
      </div>
    );
  }
  return (
    <dl className="grid grid-cols-2 gap-2">
      <StatusTile label="Masuk" entry={masuk} />
      <StatusTile label="Pulang" entry={pulang} />
    </dl>
  );
}

function StatusTile({ label, entry }: { label: string; entry: TodayEntry | null }) {
  const late = entry?.status === "Terlambat";
  return (
    <div
      className={`rounded-2xl px-4 py-3 ring-1 ${
        entry ? (late ? "bg-amber-50 ring-amber-100" : "bg-emerald-50 ring-emerald-100") : "bg-slate-50 ring-slate-100"
      }`}
    >
      <dt className="text-xs font-semibold text-slate-500">{label}</dt>
      <dd className={`mt-0.5 text-xl font-extrabold tabular-nums ${entry ? (late ? "text-amber-700" : "text-emerald-700") : "text-slate-300"}`}>
        {entry?.time ?? "--:--"}
      </dd>
      {late && <dd className="text-xs font-semibold text-amber-700">Terlambat</dd>}
    </div>
  );
}
