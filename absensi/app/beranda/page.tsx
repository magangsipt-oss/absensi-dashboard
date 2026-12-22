"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";
import {
  ArrowIcon,
  ClockIcon,
  DocumentIcon,
  PortalFooter,
  PortalHeader,
  RequestIcon,
  useEmployeeSession,
  useWitaClock,
  type EmployeeSession,
  type TodayEntry,
} from "../_components/portal";

const schedule = [
  { label: "Hadir", time: "01:00–08:19" },
  { label: "Terlambat", time: "08:20–09:30" },
  { label: "Pulang", time: "16:50–19:00" },
];

export default function DashboardPage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  const clock = useWitaClock();
  const employee = session?.employee;
  const isAdmin = !employee && session?.admin === true;

  useEffect(() => {
    if (session && !session.employee && !session.admin) router.replace("/");
  }, [session, router]);

  if (!employee && !isAdmin) {
    return <div className="min-h-screen bg-slate-50" aria-busy="true" />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <PortalHeader session={session} onLogout={() => void logout().then(() => router.replace("/"))} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <section>
          <p className="h-5 text-sm font-medium text-slate-500">
            {clock ? <span className="capitalize">{clock.date} · {clock.time} WITA</span> : null}
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Halo, {employee ? employee.nickname || employee.name : "Admin"}
          </h1>
          <p className="mt-2 text-slate-600">Pilih menu untuk mulai.</p>
        </section>

        <section className="mt-8 grid gap-4 md:grid-cols-3" aria-label="Menu utama">
          {employee ? (
            <MenuCard
              href="/absen"
              icon={<ClockIcon className="h-6 w-6" />}
              iconClass="bg-emerald-50 text-emerald-600"
              title="Absen"
              description="Status kehadiran Anda hari ini dan riwayat bulan ini."
              cta="Lihat riwayat"
            >
              <AttendanceSummary session={session} />
            </MenuCard>
          ) : (
            <MenuCard
              href="/admin"
              icon={<ClockIcon className="h-6 w-6" />}
              iconClass="bg-emerald-50 text-emerald-600"
              title="Absen"
              description="Pantau dan kelola absensi semua pegawai, rekap, dan sidik jari."
              cta="Buka dashboard absensi"
            />
          )}

          <MenuCard
            href="/dokumen"
            icon={<DocumentIcon className="h-6 w-6" />}
            iconClass="bg-sky-50 text-sky-600"
            title="Surat / Doc"
            description="Unduh dan unggah surat serta dokumen pekerjaan."
            cta="Lihat rencana"
            badge="Segera hadir"
          />

          <MenuCard
            href="/pengajuan"
            icon={<RequestIcon className="h-6 w-6" />}
            iconClass="bg-amber-50 text-amber-600"
            title="Pengajuan"
            description="Ajukan dan pantau izin, cuti, sakit, atau lembur."
            cta="Lihat rencana"
            badge="Segera hadir"
          />
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600">
          <p className="font-medium text-slate-900">Jadwal absen sidik jari (WITA)</p>
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {schedule.map((item) => (
              <div key={item.label} className="flex gap-1.5">
                <dt>{item.label}</dt>
                <dd className="font-mono font-medium text-slate-900">{item.time}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <PortalFooter />
    </div>
  );
}

function MenuCard({
  href,
  icon,
  iconClass,
  title,
  description,
  cta,
  badge,
  children,
}: {
  href: string;
  icon: ReactNode;
  iconClass: string;
  title: string;
  description: string;
  cta: string;
  badge?: string;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${iconClass}`}>{icon}</span>
        {badge && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">{badge}</span>}
      </div>
      <h2 className="mt-5 text-xl font-semibold text-slate-900">{title}</h2>
      <p className="mt-1.5 text-sm text-slate-500">{description}</p>
      {children && <div className="mt-5">{children}</div>}
      <span className="mt-auto flex items-center gap-1.5 pt-6 text-sm font-semibold text-slate-900">
        {cta}
        <ArrowIcon className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function AttendanceSummary({ session }: { session: EmployeeSession | null }) {
  if (session === null) {
    return <div className="h-[72px] animate-pulse rounded-2xl bg-slate-100" aria-hidden />;
  }
  if (!session.employee || !session.today) {
    return (
      <p className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Masuk dengan email dan PIN untuk melihat jam masuk dan pulang Anda.
      </p>
    );
  }
  const { masuk, pulang, lainnya } = session.today;
  if (lainnya) {
    return (
      <div className="rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-800">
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
    <div className={`rounded-2xl px-4 py-3 ${entry ? (late ? "bg-amber-50" : "bg-emerald-50") : "bg-slate-50"}`}>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`mt-0.5 font-mono text-lg font-semibold ${entry ? (late ? "text-amber-700" : "text-emerald-700") : "text-slate-400"}`}>
        {entry?.time ?? "--:--"}
      </dd>
      {late && <dd className="text-xs font-medium text-amber-700">Terlambat</dd>}
    </div>
  );
}
