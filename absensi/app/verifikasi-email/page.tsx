"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FingerprintIcon, MailIcon } from "../_components/portal";

type State = { status: "loading" } | { status: "ok"; email: string } | { status: "error"; message: string };

/** Halaman tujuan tautan verifikasi email admin. */
export default function VerifyEmailPage() {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    let active = true;
    const run = async () => {
      const response = await fetch("/api/admin/profile/email/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      }).catch(() => null);
      const data = (await response?.json().catch(() => ({}))) as { email?: string; error?: string } | undefined;
      if (!active) return;
      setState(
        response?.ok && data?.email
          ? { status: "ok", email: data.email }
          : { status: "error", message: data?.error ?? "Server tidak dapat dihubungi." }
      );
    };
    void run();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="ui-card ui-rise w-full max-w-md p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow">
          {state.status === "ok" ? <MailIcon className="h-7 w-7" /> : <FingerprintIcon className="h-7 w-7" />}
        </span>
        {state.status === "loading" && (
          <>
            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">Memverifikasi…</h1>
            <p className="mt-2 text-slate-500">Tunggu sebentar.</p>
          </>
        )}
        {state.status === "ok" && (
          <>
            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">Email terverifikasi</h1>
            <p className="mt-2 text-slate-500">
              Laporan dan info SIPTARA akan dikirim ke <b className="text-slate-800">{state.email}</b>.
            </p>
          </>
        )}
        {state.status === "error" && (
          <>
            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">Verifikasi gagal</h1>
            <p className="mt-2 text-slate-500">{state.message}</p>
          </>
        )}
        <Link href="/admin/profil" className="ui-btn-primary mt-7 w-full">
          Buka profil
        </Link>
        <Link href="/" className="mt-3 block text-sm font-medium text-slate-500 hover:text-slate-800">
          Ke halaman masuk
        </Link>
      </div>
    </main>
  );
}
