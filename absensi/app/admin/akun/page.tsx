"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { PortalFooter, PortalHeader, useEmployeeSession } from "../../_components/portal";

interface AdminAccount {
  id: number;
  username: string;
  name: string;
  createdBy: string;
  createdAt: string | null;
  root: boolean;
}

interface AccountsData {
  me: { id: number; username: string; name: string; root: boolean };
  accounts: AdminAccount[];
}

const minPasswordLength = 8;
const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Permintaan gagal.");
  return data;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export default function AdminAccountsPage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  const [data, setData] = useState<AccountsData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (session && !session.admin) router.replace(session.employee ? "/beranda" : "/");
  }, [session, router]);

  useEffect(() => {
    if (!session?.admin) return;
    let active = true;
    const run = async () => {
      try {
        const next = await api<AccountsData>("/api/admin/accounts");
        if (active) setData(next);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Gagal memuat akun admin.");
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [session?.admin, reloadKey]);

  if (!session?.admin) return <div className="min-h-screen bg-slate-50" aria-busy="true" />;

  const done = (message: string) => {
    setNotice(message);
    setError("");
    setReloadKey((key) => key + 1);
  };
  const fail = (failError: unknown) => {
    setNotice("");
    setError(failError instanceof Error ? failError.message : "Gagal memproses.");
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <PortalHeader session={session} onLogout={() => void logout().then(() => router.replace("/"))} />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Link href="/beranda" className="text-sm font-medium text-slate-500 hover:text-slate-800">← Kembali ke beranda</Link>
        <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Akun admin</h1>
        <p className="mt-1 text-slate-600">
          Semua admin bisa membuka dashboard absensi, keuangan, dan menyetujui pengajuan. Nama admin tercatat di setiap persetujuan.
        </p>

        {(error || notice) && (
          <p
            role={error ? "alert" : "status"}
            className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
              error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {error || notice}
          </p>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <section className="space-y-3" aria-label="Daftar admin">
            {data === null ? (
              <div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-hidden />
            ) : (
              data.accounts.map((account) => (
                <AccountRow
                  key={account.id}
                  account={account}
                  isMe={account.id === data.me.id}
                  onDone={done}
                  onError={fail}
                />
              ))
            )}
          </section>

          <AddAdminForm onDone={done} onError={fail} />
        </div>
      </main>

      <PortalFooter />
    </div>
  );
}

function AccountRow({
  account,
  isMe,
  onDone,
  onError,
}: {
  account: AdminAccount;
  isMe: boolean;
  onDone: (message: string) => void;
  onError: (error: unknown) => void;
}) {
  const [resetting, setResetting] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (task: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await task();
      onDone(message);
      setResetting(false);
      setPassword("");
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  };

  const savePassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(
      () => api("/api/admin/accounts", jsonInit("PATCH", { id: account.id, password })),
      `Password ${account.name} diganti. Sesi lamanya otomatis keluar.`
    );
  };

  const remove = () => {
    if (!window.confirm(`Hapus admin ${account.name} (${account.username})?`)) return;
    void run(
      () => api(`/api/admin/accounts?id=${account.id}`, { method: "DELETE" }),
      `Admin ${account.name} dihapus.`
    );
  };

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            {account.name}
            {account.root && <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">Utama</span>}
            {isMe && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Anda</span>}
          </p>
          <p className="mt-0.5 font-mono text-sm text-slate-500">{account.username}</p>
          {!account.root && account.createdBy && (
            <p className="mt-1 text-xs text-slate-400">Ditambahkan oleh {account.createdBy}</p>
          )}
          {account.root && <p className="mt-1 text-xs text-slate-400">Password diatur di server, tidak bisa diubah dari web.</p>}
        </div>
        {!account.root && !resetting && (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setResetting(true)}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Ganti password
            </button>
            {!isMe && (
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                className="rounded-xl border border-rose-200 px-3.5 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
              >
                Hapus
              </button>
            )}
          </div>
        )}
      </div>

      {resetting && (
        <form onSubmit={savePassword} className="mt-4 flex flex-wrap gap-2">
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={minPasswordLength}
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={`Password baru (min ${minPasswordLength} karakter)`}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
          <button
            type="button"
            onClick={() => {
              setResetting(false);
              setPassword("");
            }}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            Simpan
          </button>
        </form>
      )}
    </article>
  );
}

function AddAdminForm({ onDone, onError }: { onDone: (message: string) => void; onError: (error: unknown) => void }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api("/api/admin/accounts", jsonInit("POST", { name, username, password }));
      onDone(`Admin ${name} ditambahkan. Masuk dengan ID "${username.trim().toLowerCase()}" dan password yang tadi diisi.`);
      setName("");
      setUsername("");
      setPassword("");
    } catch (error) {
      onError(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="h-fit rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="font-semibold text-slate-900">Tambah admin</h2>
      <label className="mt-4 block text-sm font-medium text-slate-700">
        Nama
        <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Contoh: Rina Keuangan" className={inputClass} />
      </label>
      <label className="mt-3 block text-sm font-medium text-slate-700">
        Username (ID login)
        <input
          required
          pattern="[a-zA-Z0-9._\-]{3,40}"
          title="3–40 karakter: huruf, angka, titik, _ atau -"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="contoh: rina"
          className={`${inputClass} font-mono`}
        />
      </label>
      <label className="mt-3 block text-sm font-medium text-slate-700">
        Password
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={minPasswordLength}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={`Min ${minPasswordLength} karakter`}
          className={inputClass}
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="mt-5 w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
      >
        {busy ? "Menyimpan…" : "Tambah admin"}
      </button>
    </form>
  );
}
