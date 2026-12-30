"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { MailIcon, SiptLogo } from "../_components/portal";

/** Lupa password: minta tautan reset ke email yang terdaftar. */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [devLinks, setDevLinks] = useState<string[]>([]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; devLinks?: string[] };
      if (!response.ok) throw new Error(data.error ?? "Gagal mengirim.");
      setSentTo(email.trim());
      setDevLinks(data.devLinks ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Server tidak dapat dihubungi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="ui-card ui-rise w-full max-w-md p-7 sm:p-8">
        <div className="flex items-center gap-3">
          <SiptLogo className="h-11 w-11 ring-1 ring-slate-200" />
          <span className="text-lg font-extrabold tracking-tight text-slate-900">SIPTARA</span>
        </div>

        {sentTo ? (
          <div className="mt-7 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sipt-navy to-sipt-blue text-white shadow-lg">
              <MailIcon className="h-7 w-7" />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">Cek email Anda</h1>
            <p className="mt-2 text-slate-500">
              Kalau <b className="text-slate-800">{sentTo}</b> terdaftar di SIPTARA, tautan untuk membuat password baru sudah dikirim ke sana.
              Tautan berlaku 60 menit.
            </p>
            <p className="mt-3 text-sm text-slate-400">Tidak ada di kotak masuk? Cek folder spam, atau tunggu 1 menit lalu kirim ulang.</p>
            {devLinks.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-sm text-amber-800">
                Mode lokal: SMTP belum diatur, jadi email tidak dikirim. Buka tautan ini:
                {devLinks.map((link) => (
                  <a key={link} href={link} className="mt-1 block break-all font-semibold underline">
                    {link}
                  </a>
                ))}
              </div>
            )}
            <button type="button" onClick={() => setSentTo("")} className="ui-btn-secondary mt-6 w-full">
              Kirim ulang / pakai email lain
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-7">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Lupa password?</h1>
            <p className="mt-1.5 text-slate-500">Masukkan email yang terdaftar. Kami kirim tautan untuk membuat password baru.</p>
            <label htmlFor="reset-email" className="mt-6 block text-sm font-semibold text-slate-700">Email</label>
            <input
              id="reset-email"
              type="email"
              required
              maxLength={200}
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@contoh.com"
              className="ui-input mt-1.5 py-3"
            />
            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="ui-btn-primary mt-6 w-full py-3">
              {busy ? "Mengirim..." : "Kirim tautan reset"}
            </button>
            <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
              Pegawai: pakai email saat mendaftar. Admin: pakai email yang sudah diverifikasi di halaman profil.
              Tidak punya akses ke email itu? Minta admin untuk mereset password Anda.
            </p>
          </form>
        )}

        <Link href="/" className="mt-5 block text-center text-sm font-medium text-slate-500 hover:text-slate-800">
          ← Kembali ke halaman masuk
        </Link>
      </div>
    </main>
  );
}
