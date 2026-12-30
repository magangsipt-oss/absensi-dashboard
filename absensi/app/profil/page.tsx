"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  Avatar,
  CameraIcon,
  KeyIcon,
  PageHeader,
  PortalShell,
  ShieldIcon,
  useEmployeeSession,
  type EmployeeSession,
} from "../_components/portal";
import { squarePhoto } from "../_components/square-photo";

type Employee = NonNullable<EmployeeSession["employee"]>;
type Notice = { text: string; ok: boolean } | null;

const minPasswordLength = 8;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Permintaan gagal.");
  return data;
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Gagal memproses.");

/** Profil pegawai: ganti foto profil dan password sendiri. */
export default function EmployeeProfilePage() {
  const router = useRouter();
  const { session, logout, reload } = useEmployeeSession();
  const employee = session?.employee ?? null;

  useEffect(() => {
    if (session && !session.employee) router.replace(session.admin ? "/admin/profil" : "/");
  }, [session, router]);

  if (!session || !employee) return <div className="min-h-screen" aria-busy="true" />;

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
      <PageHeader
        title="Profil saya"
        tone="slate"
        icon={<ShieldIcon className="h-7 w-7" />}
        subtitle="Atur foto profil dan password Anda."
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-[340px_1fr]">
        <IdentityCard employee={employee} onChange={() => void reload()} />
        <PasswordCard employee={employee} onChange={() => void reload()} />
      </div>
    </PortalShell>
  );
}

function NoticeBox({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <div
      role={notice.ok ? "status" : "alert"}
      className={`mt-4 rounded-xl border px-3.5 py-2.5 text-sm ${
        notice.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"
      }`}
    >
      {notice.text}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

function IdentityCard({ employee, onChange }: { employee: Employee; onChange: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState(employee.photoUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    try {
      await task();
    } catch (error) {
      setNotice({ text: errorText(error), ok: false });
    } finally {
      setBusy(false);
    }
  };

  const uploadPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const original = event.target.files?.[0];
    event.target.value = "";
    if (!original) return;
    void run(async () => {
      const form = new FormData();
      form.set("file", await squarePhoto(original));
      const data = await api<{ photoUrl: string }>("/api/employee/profile/photo", { method: "POST", body: form });
      setPhotoUrl(data.photoUrl);
      onChange();
      setNotice({ text: "Foto profil diperbarui.", ok: true });
    });
  };

  const removePhoto = () =>
    void run(async () => {
      await api("/api/employee/profile/photo", { method: "DELETE" });
      setPhotoUrl(null);
      onChange();
    });

  return (
    <section className="ui-card ui-rise h-fit overflow-hidden lg:sticky lg:top-24">
      <div className="h-24 bg-gradient-to-br from-sipt-navy via-[#0a2a63] to-sipt-blue" aria-hidden />
      <div className="-mt-14 px-6 pb-6">
        <div className="relative mx-auto w-fit">
          <Avatar name={employee.name} photoUrl={photoUrl} tone="employee" className="h-28 w-28 text-4xl ring-4 ring-white shadow-lift" />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="absolute bottom-1 right-1 flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg ring-4 ring-white transition hover:bg-emerald-700 disabled:opacity-60"
            aria-label="Ganti foto profil"
            title="Ganti foto profil"
          >
            <CameraIcon className="h-4 w-4" />
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadPhoto} className="hidden" />
        </div>
        <div className="mt-4 text-center">
          <p className="text-xl font-extrabold tracking-tight text-slate-900">{employee.name}</p>
          {employee.nickname && <p className="mt-0.5 text-sm text-slate-500">{employee.nickname}</p>}
          <div className="mt-2 flex justify-center gap-1.5">
            <span className="ui-badge bg-emerald-50 text-emerald-700">Pegawai</span>
          </div>
          <div className="mt-3 flex justify-center gap-4 text-xs font-semibold">
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="text-emerald-700 hover:text-emerald-800">
              {photoUrl ? "Ganti foto" : "Pasang foto"}
            </button>
            {photoUrl && (
              <button type="button" disabled={busy} onClick={removePhoto} className="text-slate-400 hover:text-rose-600">
                Hapus foto
              </button>
            )}
          </div>
        </div>

        <dl className="mt-5 divide-y divide-slate-100 border-t border-slate-100 pt-2">
          <InfoRow label="Bagian" value={employee.department || "—"} />
          {employee.nim && <InfoRow label="NIM" value={employee.nim} />}
          <InfoRow label="Email" value={employee.email} />
        </dl>
        <p className="mt-2 text-xs text-slate-400">Nama, bagian, dan email hanya bisa diubah admin.</p>
        <NoticeBox notice={notice} />
      </div>
    </section>
  );
}

function PasswordCard({ employee, onChange }: { employee: Employee; onChange: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (next !== confirm) return setNotice({ text: "Konfirmasi password tidak sama.", ok: false });
    setBusy(true);
    setNotice(null);
    try {
      await api("/api/employee/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      setCurrent("");
      setNext("");
      setConfirm("");
      onChange();
      setNotice({ text: "Password diganti. Mulai sekarang masuk dengan password baru. Perangkat lain otomatis keluar.", ok: true });
    } catch (error) {
      setNotice({ text: errorText(error), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ui-card ui-rise h-fit p-5 sm:p-7" style={{ animationDelay: "60ms" }}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
          <KeyIcon className="h-5 w-5" />
        </span>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">Ganti password</h2>
          <p className="mt-0.5 text-sm text-slate-500">Minimal {minPasswordLength} karakter. Pakai kombinasi huruf dan angka.</p>
        </div>
      </div>

      {!employee.hasOwnPassword && (
        <p className="mt-5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm text-sky-800">
          Sekarang Anda masuk dengan email atau nama panggilan. Isi salah satunya di &quot;Password lama&quot;. Setelah diganti,
          hanya password baru yang berlaku.
        </p>
      )}

      <form onSubmit={submit} className="mt-5 grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-semibold text-slate-700">
          Password lama
          <input
            type="password"
            required
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            className="ui-input mt-1.5"
          />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Password baru
          <input
            type="password"
            required
            minLength={minPasswordLength}
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            className="ui-input mt-1.5"
          />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Ulangi password baru
          <input
            type="password"
            required
            minLength={minPasswordLength}
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            className="ui-input mt-1.5"
          />
        </label>
        <div className="sm:col-span-3">
          <button type="submit" disabled={busy} className="ui-btn-primary">
            {busy ? "Menyimpan…" : "Ganti password"}
          </button>
        </div>
      </form>
      <p className="mt-4 text-xs text-slate-400">Lupa password? Pakai &quot;Lupa password?&quot; di halaman masuk (tautan dikirim ke {employee.email}), atau minta admin mereset.</p>
      <NoticeBox notice={notice} />
    </section>
  );
}
