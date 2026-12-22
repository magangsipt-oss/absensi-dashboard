"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { FingerprintIcon } from "../_components/portal";

export default function EmployeeLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(pin)) {
      setError("PIN harus 6 angka.");
      return;
    }
    setBusy(true);
    setError("");
    const response = await fetch("/api/employee/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, pin }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => ({}))) as { error?: string } | undefined;
    setBusy(false);
    if (!response?.ok) {
      setError(data?.error ?? "Server tidak dapat dihubungi.");
      setPin("");
      return;
    }
    router.push("/");
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10 text-slate-800">
      <div className="w-full max-w-sm">
        <Link href="/" className="mx-auto flex w-fit items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <FingerprintIcon className="h-5 w-5" />
          </span>
          <span className="text-lg font-semibold tracking-tight text-slate-900">Absensi Digital</span>
        </Link>

        <form onSubmit={handleSubmit} className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-bold text-slate-900">Masuk pegawai</h1>
          <p className="mt-1 text-sm text-slate-500">Pakai email kantor dan PIN 6 angka dari admin.</p>

          <label htmlFor="email" className="mt-6 block text-sm font-medium text-slate-700">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />

          <label htmlFor="pin" className="mt-4 block text-sm font-medium text-slate-700">PIN</label>
          <input
            id="pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={6}
            required
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-4 py-3 font-mono tracking-[0.4em] outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />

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
          <p className="mt-4 text-center text-xs text-slate-500">Belum punya PIN? Minta admin mengaturnya.</p>
        </form>

        <Link href="/" className="mt-6 block text-center text-sm text-slate-500 hover:text-slate-800">← Kembali ke beranda</Link>
      </div>
    </main>
  );
}
