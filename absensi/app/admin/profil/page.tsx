"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  Avatar,
  CameraIcon,
  KeyIcon,
  MailIcon,
  PageHeader,
  PortalShell,
  ShieldIcon,
  useEmployeeSession,
} from "../../_components/portal";

interface Profile {
  id: number;
  username: string;
  name: string;
  root: boolean;
  rootUsesServerPassword: boolean;
  email: string | null;
  emailVerifiedAt: string | null;
  pendingEmail: string | null;
  notifyEmail: boolean;
  photoUrl: string | null;
  mailConfigured: boolean;
}

type Notice = { text: string; ok: boolean; link?: string } | null;

const minPasswordLength = 8;
const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Makassar", day: "numeric", month: "long", year: "numeric" });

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

const errorText = (error: unknown) => (error instanceof Error ? error.message : "Gagal memproses.");

/** Potong foto jadi persegi 512 px (JPEG) supaya ringan dan rapi di bulatan avatar. */
async function squarePhoto(file: File) {
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(512, side);
    canvas
      .getContext("2d")
      ?.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    return blob ? new File([blob], "foto.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export default function AdminProfilePage() {
  const router = useRouter();
  const { session, logout, reload } = useEmployeeSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (session && !session.admin) router.replace(session.employee ? "/beranda" : "/");
  }, [session, router]);

  useEffect(() => {
    if (!session?.admin) return;
    let active = true;
    const run = async () => {
      try {
        const data = await api<{ profile: Profile }>("/api/admin/profile");
        if (active) setProfile(data.profile);
      } catch (error) {
        if (active) setLoadError(errorText(error));
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [session?.admin]);

  if (!session?.admin) return <div className="min-h-screen" aria-busy="true" />;

  const update = (next: Profile) => {
    setProfile(next);
    void reload();
  };

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
      <PageHeader
        title="Profil saya"
        tone="slate"
        icon={<ShieldIcon className="h-7 w-7" />}
        subtitle="Atur foto, nama, email untuk laporan, dan password Anda."
      />

      {loadError && <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{loadError}</p>}

      {profile === null ? (
        !loadError && <div className="mt-8 h-72 animate-pulse rounded-3xl bg-slate-100" aria-hidden />
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[340px_1fr]">
          <IdentityCard profile={profile} onChange={update} />
          <div className="space-y-6">
            <EmailCard profile={profile} onChange={update} />
            <PasswordCard profile={profile} onChange={update} />
          </div>
        </div>
      )}
    </PortalShell>
  );
}

function Card({ icon, title, subtitle, children, delay = 0 }: { icon: ReactNode; title: string; subtitle?: string; children: ReactNode; delay?: number }) {
  return (
    <section className="ui-card ui-rise p-5 sm:p-7" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">{icon}</span>
        <div>
          <h2 className="text-lg font-extrabold tracking-tight text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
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
      {notice.link && (
        <a href={notice.link} className="mt-1 block break-all font-semibold underline">
          {notice.link}
        </a>
      )}
    </div>
  );
}

function IdentityCard({ profile, onChange }: { profile: Profile; onChange: (profile: Profile) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(profile.name);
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
      const data = await api<{ photoUrl: string }>("/api/admin/profile/photo", { method: "POST", body: form });
      onChange({ ...profile, photoUrl: data.photoUrl });
      setNotice({ text: "Foto profil diperbarui.", ok: true });
    });
  };

  const removePhoto = () =>
    void run(async () => {
      await api("/api/admin/profile/photo", { method: "DELETE" });
      onChange({ ...profile, photoUrl: null });
    });

  const saveName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void run(async () => {
      const data = await api<{ profile: Profile }>("/api/admin/profile", jsonInit("PATCH", { name }));
      onChange(data.profile);
      setNotice({ text: "Nama disimpan.", ok: true });
    });
  };

  return (
    <section className="ui-card ui-rise h-fit overflow-hidden lg:sticky lg:top-24">
      <div className="h-24 bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700" aria-hidden />
      <div className="-mt-14 px-6 pb-6">
        <div className="relative mx-auto w-fit">
          <Avatar name={profile.name} photoUrl={profile.photoUrl} className="h-28 w-28 text-4xl ring-4 ring-white shadow-lift" />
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
          <p className="text-xl font-extrabold tracking-tight text-slate-900">{profile.name}</p>
          <p className="mt-0.5 font-mono text-sm text-slate-500">{profile.username}</p>
          <div className="mt-2 flex justify-center gap-1.5">
            <span className="ui-badge bg-slate-900 text-white">{profile.root ? "Admin utama" : "Admin"}</span>
            {profile.emailVerifiedAt && <span className="ui-badge bg-emerald-50 text-emerald-700">Email terverifikasi</span>}
          </div>
          {profile.photoUrl && (
            <button type="button" disabled={busy} onClick={removePhoto} className="mt-3 text-xs font-semibold text-slate-400 hover:text-rose-600">
              Hapus foto
            </button>
          )}
        </div>

        <form onSubmit={saveName} className="mt-5 border-t border-slate-100 pt-5">
          <label className="block text-sm font-semibold text-slate-700">
            Nama tampilan
            <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} className="ui-input mt-1.5" />
          </label>
          <button type="submit" disabled={busy || !name.trim() || name.trim() === profile.name} className="ui-btn-secondary mt-3 w-full">
            Simpan nama
          </button>
        </form>
        <NoticeBox notice={notice} />
      </div>
    </section>
  );
}

function EmailCard({ profile, onChange }: { profile: Profile; onChange: (profile: Profile) => void }) {
  const verified = Boolean(profile.email && profile.emailVerifiedAt);
  const [editing, setEditing] = useState(!verified && !profile.pendingEmail);
  const [email, setEmail] = useState(profile.pendingEmail ?? "");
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

  const sendLink = (address: string) =>
    run(async () => {
      const data = await api<{ profile: Profile; devLink?: string }>("/api/admin/profile/email", jsonInit("POST", { email: address }));
      onChange(data.profile);
      setEditing(false);
      setNotice(
        data.devLink
          ? { text: "Mode lokal: SMTP belum diatur, jadi email tidak dikirim. Buka tautan ini untuk memverifikasi:", ok: true, link: data.devLink }
          : { text: `Tautan verifikasi dikirim ke ${address}. Cek kotak masuk (dan folder spam).`, ok: true }
      );
    });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendLink(email.trim());
  };

  const removeEmail = () => {
    if (!window.confirm("Lepas email ini? Laporan tidak akan dikirim lagi ke email ini.")) return;
    void run(async () => {
      const data = await api<{ profile: Profile }>("/api/admin/profile/email", { method: "DELETE" });
      onChange(data.profile);
      setEmail("");
      setEditing(true);
    });
  };

  const sendTest = () =>
    void run(async () => {
      const data = await api<{ delivered: boolean }>("/api/admin/profile/email/test", { method: "POST" });
      setNotice({
        text: data.delivered ? `Email tes dikirim ke ${profile.email}.` : "Mode lokal: email tes hanya ditulis ke log server.",
        ok: true,
      });
    });

  const toggleNotify = () =>
    void run(async () => {
      const data = await api<{ profile: Profile }>("/api/admin/profile", jsonInit("PATCH", { notifyEmail: !profile.notifyEmail }));
      onChange(data.profile);
    });

  return (
    <Card icon={<MailIcon className="h-5 w-5" />} title="Email untuk laporan" subtitle="Info dan laporan SIPTARA (misalnya pengajuan baru) dikirim ke email yang sudah terverifikasi." delay={60}>
      {!profile.mailConfigured && (
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
          Server email (SMTP) belum diatur. Di server lokal, tautan verifikasi ditampilkan langsung di halaman ini.
        </p>
      )}

      {verified && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900">{profile.email}</p>
            <p className="text-xs text-emerald-700">
              ✓ Terverifikasi {profile.emailVerifiedAt ? `sejak ${dateFormat.format(new Date(profile.emailVerifiedAt))}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={sendTest} className="ui-btn-secondary py-2">Kirim email tes</button>
            {!editing && (
              <button type="button" disabled={busy} onClick={() => setEditing(true)} className="ui-btn-secondary py-2">Ganti</button>
            )}
            <button type="button" disabled={busy} onClick={removeEmail} className="ui-btn-danger py-2">Lepas</button>
          </div>
        </div>
      )}

      {profile.pendingEmail && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-900">{profile.pendingEmail}</p>
            <p className="text-xs text-amber-700">Menunggu verifikasi · buka tautan di email (berlaku 24 jam)</p>
          </div>
          <button type="button" disabled={busy} onClick={() => void sendLink(profile.pendingEmail!)} className="ui-btn-secondary py-2">
            Kirim ulang
          </button>
        </div>
      )}

      {editing && (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="email"
            required
            maxLength={200}
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nama@contoh.com"
            className="ui-input flex-1"
          />
          <button type="submit" disabled={busy} className="ui-btn-primary whitespace-nowrap">
            {busy ? "Mengirim…" : "Kirim tautan verifikasi"}
          </button>
          {verified && (
            <button type="button" onClick={() => setEditing(false)} className="ui-btn-secondary">Batal</button>
          )}
        </form>
      )}

      {verified && (
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-slate-50 px-4 py-3">
          <span>
            <span className="block text-sm font-semibold text-slate-900">Kirim notifikasi ke email ini</span>
            <span className="block text-xs text-slate-500">Pengajuan baru dan info penting lainnya.</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={profile.notifyEmail}
            disabled={busy}
            onClick={toggleNotify}
            className={`relative h-7 w-12 shrink-0 rounded-full transition ${profile.notifyEmail ? "bg-emerald-600" : "bg-slate-300"}`}
          >
            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${profile.notifyEmail ? "left-6" : "left-1"}`} />
          </button>
        </label>
      )}

      <NoticeBox notice={notice} />
    </Card>
  );
}

function PasswordCard({ profile, onChange }: { profile: Profile; onChange: (profile: Profile) => void }) {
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
      await api("/api/admin/profile/password", jsonInit("POST", { currentPassword: current, newPassword: next }));
      setCurrent("");
      setNext("");
      setConfirm("");
      onChange({ ...profile, rootUsesServerPassword: false });
      setNotice({ text: "Password diganti. Perangkat lain yang memakai akun ini otomatis keluar.", ok: true });
    } catch (error) {
      setNotice({ text: errorText(error), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card icon={<KeyIcon className="h-5 w-5" />} title="Ganti password" subtitle={`Minimal ${minPasswordLength} karakter. Pakai kombinasi huruf dan angka.`} delay={120}>
      {profile.rootUsesServerPassword && (
        <p className="mb-4 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm text-sky-800">
          Admin utama sekarang memakai password dari pengaturan server. Setelah diganti di sini, password server tidak berlaku lagi.
        </p>
      )}
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-semibold text-slate-700">
          Password lama
          <input type="password" required autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} className="ui-input mt-1.5" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Password baru
          <input type="password" required minLength={minPasswordLength} autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} className="ui-input mt-1.5" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          Ulangi password baru
          <input type="password" required minLength={minPasswordLength} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} className="ui-input mt-1.5" />
        </label>
        <div className="sm:col-span-3">
          <button type="submit" disabled={busy} className="ui-btn-primary">{busy ? "Menyimpan…" : "Ganti password"}</button>
        </div>
      </form>
      <NoticeBox notice={notice} />
    </Card>
  );
}
