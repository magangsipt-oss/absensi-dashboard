"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { FingerprintIcon, useEmployeeSession, useWitaClock } from "./_components/portal";
import { loginAdmin } from "../lib/admin-login-client";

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

    if (loginId.toLowerCase() === "admin") {
      const adminError = await loginAdmin(password);
      setBusy(false);
      if (adminError) {
        setError(adminError);
        setPassword("");
        return;
      }
      router.push("/beranda");
      return;
    }

    const response = await fetch("/api/employee/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: loginId, pin: password }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => ({}))) as { error?: string } | undefined;
    setBusy(false);
    if (!response?.ok) {
      setError(data?.error === "Isi email dan PIN 6 angka." ? "ID atau password salah." : data?.error ?? "Server tidak dapat dihubungi.");
      setPassword("");
      return;
    }
    router.push("/beranda");
  };

  return (
    <main className="flex min-h-screen flex-col bg-[radial-gradient(circle_at_top,_#d1fae5,_#f8fafc_45%)] px-4 text-slate-800">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/25">
            <FingerprintIcon className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-4xl font-black tracking-tight text-slate-900">SIPT</h1>
          <p className="mt-1 text-sm font-medium text-slate-500">Absensi Digital</p>
          <p className="mt-3 h-5 text-xs text-slate-400">
            {clock ? <span className="capitalize">{clock.date} · {clock.time} WITA</span> : null}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <label htmlFor="login-id" className="block text-sm font-medium text-slate-700">ID</label>
          <input
            id="login-id"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={id}
            onChange={(event) => setId(event.target.value)}
            placeholder="Email pegawai"
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />

          <label htmlFor="login-password" className="mt-4 block text-sm font-medium text-slate-700">Password</label>
          <div className="relative mt-1.5">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="PIN 6 angka"
              className="w-full rounded-xl border border-slate-300 py-3 pl-4 pr-20 outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              className="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-slate-500 hover:text-slate-800"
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

          <button
            type="submit"
            disabled={busy}
            className="mt-6 w-full rounded-xl bg-emerald-600 px-4 py-3 font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "Memeriksa..." : "Masuk"}
          </button>
          <p className="mt-4 text-center text-xs text-slate-500">Belum punya password? Minta admin mengatur PIN Anda.</p>
        </form>
      </div>

      <footer className="flex flex-wrap justify-center gap-x-5 gap-y-2 pb-8 text-sm text-slate-500">
        <Link href="/nation" className="hover:text-slate-800">Daftar pegawai baru</Link>
        <Link href="/privacy" className="hover:text-slate-800">Kebijakan privasi</Link>
      </footer>
    </main>
  );
}
