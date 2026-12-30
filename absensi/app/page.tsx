"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowIcon, FingerprintIcon, SiptLogo, UserPlusIcon, useEmployeeSession, useWitaClock } from "./_components/portal";

export default function LoginPage() {
  const router = useRouter();
  const { session } = useEmployeeSession();
  const clock = useWitaClock();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session?.employee || session?.admin) router.replace("/beranda");
  }, [session, router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const loginId = id.trim();
    if (!loginId || !password) {
      setError("Isi ID dan password.");
      return;
    }
    setBusy(true);
    setError("");

    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: loginId, password }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => ({}))) as { error?: string; role?: string } | undefined;
    setBusy(false);
    if (!response?.ok) {
      setError(data?.error ?? "Server tidak dapat dihubungi.");
      setPassword("");
      return;
    }
    // Halaman admin lama masih membaca tanda ini.
    if (data?.role === "admin") window.localStorage.setItem("admin_authenticated", "true");
    router.push("/beranda");
  };

  return (
    <main className="flex min-h-screen flex-col text-slate-800 lg:flex-row">
      <aside className="relative overflow-hidden bg-gradient-to-br from-sipt-navy via-[#0a2a63] to-sipt-blue px-6 pb-14 pt-10 text-white lg:flex lg:w-[46%] lg:flex-col lg:justify-between lg:px-14 lg:py-14">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-sipt-red/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-sipt-green/30 blur-3xl" />
        <FingerprintIcon className="pointer-events-none absolute -bottom-16 -right-10 hidden h-80 w-80 text-white/[0.07] lg:block" />

        <div className="relative flex items-center gap-3">
          <SiptLogo className="h-14 w-14 shadow-lg ring-2 ring-white/30" />
          <span className="leading-tight">
            <span className="block text-2xl font-extrabold tracking-tight">SIPTARA</span>
            <span className="block max-w-xs text-sm leading-snug text-blue-100">Sistem Informasi Pengelolaan Terpadu Administrasi dan Rekap Aktivitas</span>
          </span>
        </div>

        <div className="relative mt-10 lg:mt-0">
          <p className="h-6 text-sm font-medium text-blue-100">{clock ? <span className="capitalize">{clock.date}</span> : null}</p>
          <p className="mt-1 h-16 text-6xl font-extrabold tabular-nums tracking-tight lg:h-20 lg:text-7xl">
            {clock ? (
              <>
                {clock.time}
                <span className="ml-2 align-top text-lg font-semibold text-blue-100">WITA</span>
              </>
            ) : null}
          </p>
          <h1 className="mt-8 hidden max-w-md text-3xl font-extrabold leading-tight tracking-tight lg:block">
            Absen, ajukan izin, dan catat keuangan project dalam satu tempat.
          </h1>
          <ul className="mt-6 hidden space-y-3 text-[15px] text-blue-50 lg:block">
            {["Absen sidik jari tercatat otomatis", "Pengajuan izin, sakit, PHL, dan dispensasi", "Pengeluaran dan nota per project"].map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/15 text-xs">✓</span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative mt-8 hidden text-sm text-blue-100/80 lg:block">© {new Date().getFullYear()} SIPTARA · SIPT</p>
      </aside>

      <div className="relative -mt-8 flex flex-1 flex-col rounded-t-[2rem] bg-[#f6f8fa] px-4 lg:mt-0 lg:rounded-none lg:bg-transparent">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <div className="ui-rise">
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">Selamat datang</h2>
            <p className="mt-1.5 text-slate-500">Masuk untuk melanjutkan ke beranda.</p>
          </div>

          <form onSubmit={handleSubmit} className="ui-card ui-rise mt-7 p-6 sm:p-7" style={{ animationDelay: "60ms" }}>
            <label htmlFor="login-id" className="block text-sm font-semibold text-slate-700">ID</label>
            <input
              id="login-id"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={id}
              onChange={(event) => setId(event.target.value)}
              placeholder="Nama pegawai atau username admin"
              className="ui-input mt-1.5 py-3"
            />

            <div className="mt-4 flex items-baseline justify-between gap-3">
              <label htmlFor="login-password" className="block text-sm font-semibold text-slate-700">Password</label>
              <Link href="/lupa-password" className="text-xs font-semibold text-sipt-blue hover:underline">
                Lupa password?
              </Link>
            </div>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Email atau nama panggilan"
                className="ui-input py-3 pr-20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                className="absolute inset-y-1.5 right-1.5 rounded-lg px-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              >
                {showPassword ? "Tutup" : "Lihat"}
              </button>
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="ui-btn-primary mt-6 w-full py-3 text-[15px]">
              {busy ? "Memeriksa..." : "Masuk"}
              {!busy && <ArrowIcon className="h-4 w-4" />}
            </button>
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-center text-xs leading-relaxed text-slate-500">
              Pegawai: ID = <b className="font-semibold text-slate-700">nama</b>, password = <b className="font-semibold text-slate-700">email</b> atau <b className="font-semibold text-slate-700">nama panggilan</b> (atau password yang sudah Anda buat). Sidik jari harus sudah terdaftar.
            </p>
          </form>

          <Link
            href="/nation"
            className="group ui-rise mt-4 flex items-center gap-4 rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            style={{ animationDelay: "120ms" }}
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-emerald-600 shadow-sm ring-1 ring-emerald-100">
              <UserPlusIcon className="h-6 w-6" />
            </span>
            <span className="flex-1">
              <span className="block font-bold text-slate-900">Pendaftaran absen</span>
              <span className="block text-sm text-slate-500">Pegawai baru? Daftar dan rekam sidik jari di sini.</span>
            </span>
            <ArrowIcon className="h-5 w-5 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
          </Link>
        </div>

        <footer className="flex justify-center pb-8 text-sm text-slate-500">
          <Link href="/privacy" className="transition hover:text-emerald-700">Kebijakan privasi</Link>
        </footer>
      </div>
    </main>
  );
}
