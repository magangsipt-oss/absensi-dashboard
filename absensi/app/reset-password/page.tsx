"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { KeyIcon, SiptLogo } from "../_components/portal";

type Info = { name: string; loginId: string; kind: "employee" | "admin"; minLength: number };
type State =
  | { status: "loading" }
  | { status: "ready"; info: Info }
  | { status: "done"; loginId: string }
  | { status: "invalid"; message: string };

/** Tujuan tautan reset dari email: buat password baru. */
export default function ResetPasswordPage() {
  const [token, setToken] = useState("");
  const [state, setState] = useState<State>({ status: "loading" });
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("token") ?? "";
    let active = true;
    const run = async () => {
      const response = await fetch(`/api/password-reset/confirm?token=${encodeURIComponent(value)}`, { cache: "no-store" }).catch(() => null);
      const data = (await response?.json().catch(() => ({}))) as (Info & { error?: string }) | undefined;
      if (!active) return;
      setToken(value);
      setState(
        response?.ok && data?.name
          ? { status: "ready", info: data }
          : { status: "invalid", message: data?.error ?? "Server tidak dapat dihubungi." }
      );
    };
    void run();
    return () => {
      active = false;
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (next !== confirm) return setError("Konfirmasi password tidak sama.");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: next }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; loginId?: string };
      if (!response.ok) throw new Error(data.error ?? "Gagal menyimpan.");
      setState({ status: "done", loginId: data.loginId ?? "" });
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

        {state.status === "loading" && <div className="mt-7 h-48 animate-pulse rounded-2xl bg-slate-100" aria-busy="true" />}

        {state.status === "invalid" && (
          <div className="mt-7">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Tautan tidak berlaku</h1>
            <p className="mt-2 text-slate-500">{state.message}</p>
            <Link href="/lupa-password" className="ui-btn-primary mt-6 w-full">Minta tautan baru</Link>
          </div>
        )}

        {state.status === "ready" && (
          <form onSubmit={submit} className="mt-7">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Buat password baru</h1>
            <p className="mt-1.5 text-slate-500">
              Untuk <b className="text-slate-800">{state.info.name}</b> ({state.info.kind === "admin" ? "admin" : "pegawai"}). Minimal{" "}
              {state.info.minLength} karakter.
            </p>
            <label className="mt-6 block text-sm font-semibold text-slate-700">
              Password baru
              <input
                type="password"
                required
                minLength={state.info.minLength}
                autoComplete="new-password"
                value={next}
                onChange={(event) => setNext(event.target.value)}
                className="ui-input mt-1.5 py-3"
              />
            </label>
            <label className="mt-4 block text-sm font-semibold text-slate-700">
              Ulangi password baru
              <input
                type="password"
                required
                minLength={state.info.minLength}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                className="ui-input mt-1.5 py-3"
              />
            </label>
            {error && (
              <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="ui-btn-primary mt-6 w-full py-3">
              {busy ? "Menyimpan..." : "Simpan password baru"}
            </button>
            {state.info.kind === "employee" && (
              <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-500">
                Setelah disimpan, email dan nama panggilan tidak bisa lagi dipakai sebagai password.
              </p>
            )}
          </form>
        )}

        {state.status === "done" && (
          <div className="mt-7 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg">
              <KeyIcon className="h-7 w-7" />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">Password diganti</h1>
            <p className="mt-2 text-slate-500">
              Silakan masuk dengan password baru{state.loginId ? <> (ID: <b className="text-slate-800">{state.loginId}</b>)</> : null}.
            </p>
            <Link href="/" className="ui-btn-primary mt-6 w-full">Ke halaman masuk</Link>
          </div>
        )}

        {state.status !== "done" && (
          <Link href="/" className="mt-5 block text-center text-sm font-medium text-slate-500 hover:text-slate-800">
            ← Kembali ke halaman masuk
          </Link>
        )}
      </div>
    </main>
  );
}
