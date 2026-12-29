"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { loginAdmin } from "../../../lib/admin-login-client";
import { ShieldIcon } from "../../_components/portal";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password.trim()) {
      setError("Masukkan password admin.");
      return;
    }
    setBusy(true);
    const loginError = await loginAdmin(password, username.trim() || "admin");
    setBusy(false);
    if (loginError) {
      setError(loginError);
      return;
    }
    setError("");
    router.push("/admin");
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10 text-slate-800">
      <div className="ui-rise w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow">
            <ShieldIcon className="h-7 w-7" />
          </span>
          <p className="ui-eyebrow mt-5">SIPTARA · Admin</p>
          <h1 className="ui-title mt-1.5">Masuk ke sistem</h1>
          <p className="ui-subtitle">Kelola absensi, pegawai, dan perangkat fingerprint.</p>
        </div>

        <div className="ui-card p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="username" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Username
              </label>
              <input
                id="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="ui-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Masukkan password admin"
                className="ui-input"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
                {error}
              </div>
            )}

            <button type="submit" disabled={busy} className="ui-btn-primary w-full py-3 text-[15px]">
              {busy ? "Memeriksa..." : "Masuk"}
            </button>
          </form>
        </div>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="text-sm font-medium text-slate-500 transition hover:text-slate-900"
          >
            ← Kembali
          </button>
        </div>
      </div>
    </main>
  );
}
