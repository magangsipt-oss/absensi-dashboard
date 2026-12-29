"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ArrowIcon, PageHeader, PortalShell, RequestIcon, ShieldIcon, useEmployeeSession } from "../_components/portal";
import { usePhlTotals } from "./leave-summary";

/** Halaman pilihan: kelola pengajuan (admin) atau buat pengajuan. */
export default function LeaveChooserPage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  const signedIn = Boolean(session?.employee || session?.admin);
  const isAdmin = session?.admin === true;
  const [pending, setPending] = useState<number | null>(null);
  const phlTotals = usePhlTotals(isAdmin);

  useEffect(() => {
    if (session && !signedIn) router.replace("/");
  }, [session, signedIn, router]);

  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    void fetch("/api/leave-requests?status=PENDING", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { counts?: Record<string, number> } | null) => {
        if (active) setPending(data?.counts?.PENDING ?? 0);
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [signedIn]);

  if (!signedIn) return <div className="min-h-screen" aria-busy="true" />;

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
      <PageHeader
        title="Pengajuan"
        tone="amber"
        icon={<RequestIcon className="h-7 w-7" />}
        subtitle="Pilih yang ingin Anda lakukan."
      />

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <ChoiceCard
          href="/pengajuan/kelola"
          locked={!isAdmin}
          delay={60}
          tone="slate"
          icon={<ShieldIcon className="h-7 w-7" />}
          eyebrow="Admin"
          title="Kelola pengajuan"
          description="Setujui atau tolak pengajuan pegawai, dan lihat rekap PHL per pegawai."
          cta="Buka halaman admin"
          badge={isAdmin && pending ? `${pending} menunggu` : undefined}
          stat={
            isAdmin && (
              <div className="mt-5 flex items-center gap-4 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 px-4 py-3 text-white shadow-lg shadow-violet-500/20">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-100">Total PHL disetujui {phlTotals?.year ?? ""}</p>
                  <p className="text-2xl font-extrabold tabular-nums">
                    {phlTotals ? phlTotals.approved.days : "…"} <span className="text-sm font-semibold text-violet-100">hari</span>
                  </p>
                </div>
                <div className="ml-auto text-right text-xs text-violet-100">
                  <p>{phlTotals?.approved.count ?? 0} pengajuan</p>
                  <p>{phlTotals?.pending.days ?? 0} hari menunggu</p>
                </div>
              </div>
            )
          }
          points={["Setujui / tolak dengan catatan", "Rekap PHL per pegawai", "Lampiran surat pegawai"]}
        />
        <ChoiceCard
          href="/pengajuan/buat"
          delay={120}
          tone="amber"
          icon={<RequestIcon className="h-7 w-7" />}
          eyebrow={isAdmin ? "Atas nama pegawai" : "Pegawai"}
          title="Buat pengajuan"
          description={
            isAdmin
              ? "Buatkan pengajuan izin, sakit, PHL, atau dispensasi untuk pegawai."
              : "Ajukan izin, sakit, PHL, atau dispensasi, lalu pantau statusnya."
          }
          cta="Isi form pengajuan"
          badge={!isAdmin && pending ? `${pending} menunggu` : undefined}
          points={["Izin, Sakit, PHL, Dispensasi", "Lampirkan foto / PDF surat", "Riwayat dan status pengajuan"]}
        />
      </div>
    </PortalShell>
  );
}

const tones = {
  slate: { tile: "from-slate-700 to-slate-900 shadow-slate-900/25", cta: "text-slate-900", eyebrow: "text-slate-500" },
  amber: { tile: "from-amber-400 to-orange-500 shadow-amber-500/30", cta: "text-amber-700", eyebrow: "text-amber-600" },
};

function ChoiceCard({
  href,
  locked = false,
  delay,
  tone,
  icon,
  eyebrow,
  title,
  description,
  cta,
  badge,
  stat,
  points,
}: {
  href: string;
  locked?: boolean;
  delay: number;
  tone: keyof typeof tones;
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
  cta: string;
  badge?: string;
  points: string[];
  stat?: ReactNode;
}) {
  const style = tones[tone];
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${style.tile}`}>{icon}</span>
        {badge && (
          <span className="ui-badge bg-amber-100 text-amber-800 ring-1 ring-amber-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" aria-hidden />
            {badge}
          </span>
        )}
        {locked && <span className="ui-badge bg-slate-100 text-slate-500">🔒 Khusus admin</span>}
      </div>
      <p className={`mt-6 text-xs font-bold uppercase tracking-[0.14em] ${style.eyebrow}`}>{eyebrow}</p>
      <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">{title}</h2>
      <p className="mt-2 leading-relaxed text-slate-500">{description}</p>
      {stat}
      <ul className="mt-5 space-y-2 text-sm text-slate-600">
        {points.map((point) => (
          <li key={point} className="flex items-center gap-2.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-bold text-emerald-600">✓</span>
            {point}
          </li>
        ))}
      </ul>
      <span className={`mt-auto flex items-center gap-1.5 pt-7 text-sm font-bold ${locked ? "text-slate-400" : style.cta}`}>
        {locked ? "Masuk sebagai admin untuk membuka" : cta}
        {!locked && <ArrowIcon className="h-4 w-4 transition group-hover:translate-x-1" />}
      </span>
    </>
  );

  const className = "ui-card ui-rise group flex flex-col p-7 sm:p-8";
  if (locked) {
    return (
      <div aria-disabled="true" className={`${className} opacity-60`} style={{ animationDelay: `${delay}ms` }}>
        {body}
      </div>
    );
  }
  return (
    <Link
      href={href}
      style={{ animationDelay: `${delay}ms` }}
      className={`${className} transition duration-300 hover:-translate-y-1 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600`}
    >
      {body}
    </Link>
  );
}
