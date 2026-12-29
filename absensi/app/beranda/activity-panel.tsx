"use client";

import { useCallback, useEffect, useState } from "react";
import { getAttendanceDateKey } from "../../lib/attendance-calendar";

interface ActivityItem {
  id: number;
  category: string;
  action: string;
  actorType: string;
  actorName: string;
  message: string;
  ip: string | null;
  createdAt: string;
}

interface TodayLogin {
  actorType: string;
  actorName: string;
  lastAt: string;
  count: number;
}

interface ActivityPage {
  items: ActivityItem[];
  nextCursor: number | null;
  todayLogins?: TodayLogin[];
}

const filters = [
  { key: "", label: "Semua" },
  { key: "auth", label: "Login" },
  { key: "leave", label: "Pengajuan" },
  { key: "finance", label: "Keuangan" },
  { key: "admin", label: "Admin" },
];

const dotColor: Record<string, string> = {
  auth: "bg-emerald-500",
  leave: "bg-amber-500",
  finance: "bg-sky-500",
  admin: "bg-violet-500",
};

const timeFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Makassar",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const formatTime = (iso: string) => timeFormat.format(new Date(iso)).replace(".", ":");

function dayLabel(dateKey: string) {
  const today = getAttendanceDateKey(new Date());
  const yesterday = getAttendanceDateKey(new Date(Date.now() - 86_400_000));
  if (dateKey === today) return "Hari ini";
  if (dateKey === yesterday) return "Kemarin";
  return dayFormat.format(new Date(`${dateKey}T00:00:00Z`));
}

async function fetchPage(category: string, before?: number) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (before) params.set("before", String(before));
  const response = await fetch(`/api/activity?${params}`, { cache: "no-store" });
  const data = (await response.json().catch(() => ({}))) as ActivityPage & { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Gagal memuat log aktivitas.");
  return data;
}

/** Login hari ini + log aktivitas. Hanya dipakai di beranda admin. */
export function ActivityPanel() {
  const [category, setCategory] = useState("");
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [todayLogins, setTodayLogins] = useState<TodayLogin[] | null>(null);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [loadedMore, setLoadedMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadFirstPage = useCallback(async (selected: string) => {
    try {
      const page = await fetchPage(selected);
      setItems(page.items);
      setNextCursor(page.nextCursor);
      setTodayLogins(page.todayLogins ?? []);
      setLoadedMore(false);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat log aktivitas.");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadFirstPage(category), 0);
    return () => window.clearTimeout(timer);
  }, [category, loadFirstPage]);

  // Segarkan tiap menit, kecuali admin sedang membaca halaman lama.
  useEffect(() => {
    if (loadedMore) return;
    const timer = window.setInterval(() => void loadFirstPage(category), 60_000);
    return () => window.clearInterval(timer);
  }, [category, loadedMore, loadFirstPage]);

  const loadMore = async () => {
    if (!nextCursor) return;
    setBusy(true);
    try {
      const page = await fetchPage(category, nextCursor);
      setItems((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
      setLoadedMore(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Gagal memuat log aktivitas.");
    } finally {
      setBusy(false);
    }
  };

  const groups: { dateKey: string; items: ActivityItem[] }[] = [];
  for (const item of items ?? []) {
    const dateKey = getAttendanceDateKey(new Date(item.createdAt));
    const last = groups[groups.length - 1];
    if (last?.dateKey === dateKey) last.items.push(item);
    else groups.push({ dateKey, items: [item] });
  }

  return (
    <section className="mt-5 grid gap-5 lg:grid-cols-[320px_1fr]" aria-label="Aktivitas">
      <div className="ui-card ui-rise h-fit p-5 sm:p-6" style={{ animationDelay: "300ms" }}>
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900">Login hari ini</h2>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
            {todayLogins?.length ?? 0} orang
          </span>
        </div>
        {todayLogins === null ? (
          <div className="mt-4 h-24 animate-pulse rounded-xl bg-slate-100" aria-hidden />
        ) : todayLogins.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">Belum ada yang masuk hari ini.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {todayLogins.map((login) => (
              <li key={`${login.actorType}:${login.actorName}`} className="flex items-center gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                    login.actorType === "admin" ? "bg-slate-900 text-white" : "bg-emerald-100 text-emerald-800"
                  }`}
                  aria-hidden
                >
                  {login.actorName.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{login.actorName}</span>
                  <span className="block text-xs text-slate-500">
                    {login.actorType === "admin" ? "Admin" : "Pegawai"}
                    {login.count > 1 ? ` · ${login.count}× masuk` : ""}
                  </span>
                </span>
                <span className="rounded-lg bg-slate-50 px-2 py-1 text-sm font-bold tabular-nums text-slate-700">{formatTime(login.lastAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="ui-card ui-rise p-5 sm:p-6" style={{ animationDelay: "340ms" }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-900">Log aktivitas</h2>
          <button
            type="button"
            onClick={() => void loadFirstPage(category)}
            className="text-sm font-medium text-slate-500 hover:text-slate-900"
          >
            ↻ Segarkan
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Saring aktivitas">
          {filters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={category === filter.key}
              onClick={() => {
                setItems(null);
                setCategory(filter.key);
              }}
              className={`rounded-full px-3 py-1 text-sm font-medium transition ${
                category === filter.key ? "bg-emerald-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {error && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}

        {items === null && !error ? (
          <div className="mt-4 h-40 animate-pulse rounded-xl bg-slate-100" aria-hidden />
        ) : items && items.length === 0 ? (
          <p className="mt-6 text-center text-sm text-slate-500">Belum ada aktivitas.</p>
        ) : (
          <div className="mt-4 space-y-5">
            {groups.map((group) => (
              <div key={group.dateKey}>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{dayLabel(group.dateKey)}</p>
                <ul className="mt-2 divide-y divide-slate-100">
                  {group.items.map((item) => {
                    const failed = item.action === "login_failed";
                    return (
                      <li key={item.id} className="flex items-start gap-3 py-2.5" title={item.ip ? `IP ${item.ip}` : undefined}>
                        <span className="w-11 shrink-0 pt-0.5 text-xs font-semibold tabular-nums text-slate-400">{formatTime(item.createdAt)}</span>
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${failed ? "bg-rose-500" : dotColor[item.category] ?? "bg-slate-400"}`}
                          aria-hidden
                        />
                        <p className={`min-w-0 flex-1 text-sm ${failed ? "text-rose-700" : "text-slate-700"}`}>
                          <span className="font-semibold text-slate-900">{item.actorName}</span>{" "}
                          {item.actorType === "admin" && (
                            <span className="mr-1 rounded bg-slate-100 px-1.5 py-px text-[11px] font-semibold text-slate-600">Admin</span>
                          )}
                          {item.message}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        {nextCursor && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadMore()}
            className="mt-4 w-full rounded-xl border border-slate-200 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-60"
          >
            {busy ? "Memuat…" : "Muat lebih banyak"}
          </button>
        )}
      </div>
    </section>
  );
}
