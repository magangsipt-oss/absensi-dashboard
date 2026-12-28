"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import { PortalFooter, PortalHeader, useEmployeeSession } from "../_components/portal";
import { getAttendanceDateKey } from "../../lib/attendance-calendar";
import { downloadCsv } from "../../lib/download-csv";

interface Project {
  id: number;
  name: string;
  description: string;
  total: number;
  count: number;
}

interface Receipt {
  id: number;
  fileName: string;
  mimeType: string;
  size: number;
}

interface Expense {
  id: number;
  projectId: number;
  date: string;
  description: string;
  category: string;
  amount: number;
  note: string;
  createdBy: string;
  receipts: Receipt[];
}

type EditableField = "date" | "description" | "category" | "amount" | "note";
const columns: EditableField[] = ["date", "description", "category", "amount", "note"];
const categories = ["Material", "Sewa alat", "Transport", "BBM", "Konsumsi", "Upah", "Lain-lain"];
const rupiah = new Intl.NumberFormat("id-ID");
const formatRupiah = (value: number) => `Rp ${rupiah.format(value)}`;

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

/** Perkecil foto besar sebelum diunggah supaya cepat dan hemat ruang. */
async function shrinkImage(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export default function FinancePage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  const signedIn = Boolean(session?.employee || session?.admin);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [rows, setRows] = useState<Expense[]>([]);
  const [loadedProjectId, setLoadedProjectId] = useState<number | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [savingIds, setSavingIds] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [newProject, setNewProject] = useState<string | null>(null);
  const [receiptRowId, setReceiptRowId] = useState<number | null>(null);
  const pendingFocusRef = useRef<string | null>(null);

  const rowsRef = useRef<Expense[]>([]);
  const savedRef = useRef(new Map<number, Expense>());
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    if (session && !signedIn) router.replace("/");
  }, [session, signedIn, router]);

  const loadProjects = useCallback(async () => {
    const data = await api<{ projects: Project[] }>("/api/finance/projects");
    setProjects(data.projects);
    return data.projects;
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const run = async () => {
      try {
        const list = await loadProjects();
        if (cancelled) return;
        const fromUrl = Number(new URLSearchParams(window.location.search).get("project"));
        setProjectId((current) => current ?? (list.find((p) => p.id === fromUrl) ?? list[0])?.id ?? null);
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Gagal memuat project.");
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [signedIn, loadProjects]);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    window.history.replaceState(null, "", `?project=${projectId}`);
    void api<{ expenses: Expense[] }>(`/api/finance/expenses?projectId=${projectId}`)
      .then((data) => {
        if (cancelled) return;
        savedRef.current = new Map(data.expenses.map((expense) => [expense.id, expense]));
        setRows(data.expenses);
        setRowErrors({});
        setLoadedProjectId(projectId);
      })
      .catch((reason: Error) => !cancelled && setError(reason.message));
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Fokus ke sel baris baru setelah baris itu tampil.
  useEffect(() => {
    const key = pendingFocusRef.current;
    if (key && focusCell(key)) pendingFocusRef.current = null;
  }, [rows]);

  const replaceRow = (expense: Expense) => {
    savedRef.current.set(expense.id, expense);
    setRows((current) => current.map((row) => (row.id === expense.id ? expense : row)));
  };

  const updateReceipts = (id: number, receipts: Receipt[]) => {
    const saved = savedRef.current.get(id);
    if (saved) savedRef.current.set(id, { ...saved, receipts });
    setRows((current) => current.map((row) => (row.id === id ? { ...row, receipts } : row)));
  };

  const setRowError = (id: number, message: string | null) =>
    setRowErrors((current) => {
      const next = { ...current };
      if (message) next[id] = message;
      else delete next[id];
      return next;
    });

  const editCell = (id: number, field: EditableField, value: string | number) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));

  const commitCell = async (id: number, field: EditableField) => {
    const row = rowsRef.current.find((item) => item.id === id);
    const saved = savedRef.current.get(id);
    if (!row || !saved || row[field] === saved[field]) return;
    setSavingIds((current) => [...current, id]);
    try {
      const data = await api<{ expense: Expense }>("/api/finance/expenses", jsonInit("PATCH", { id, [field]: row[field] }));
      replaceRow({ ...data.expense, ...pickUnsaved(rowsRef.current.find((item) => item.id === id), data.expense, field) });
      setRowError(id, null);
      void loadProjects();
    } catch (reason) {
      setRowError(id, reason instanceof Error ? reason.message : "Gagal menyimpan.");
    } finally {
      setSavingIds((current) => current.filter((item) => item !== id));
    }
  };

  const addRow = async (focusField: EditableField = "description") => {
    if (!projectId) return;
    try {
      const data = await api<{ expense: Expense }>(
        "/api/finance/expenses",
        jsonInit("POST", { projectId, date: getAttendanceDateKey(new Date()) })
      );
      savedRef.current.set(data.expense.id, data.expense);
      setRows((current) => [...current, data.expense]);
      pendingFocusRef.current = `${data.expense.id}:${focusField}`;
      void loadProjects();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Gagal menambah baris.");
    }
  };

  const deleteRow = async (row: Expense) => {
    const label = row.description || `baris tanggal ${row.date}`;
    if (!window.confirm(`Hapus "${label}"${row.receipts.length ? ` beserta ${row.receipts.length} nota` : ""}?`)) return;
    try {
      await api("/api/finance/expenses?id=" + row.id, { method: "DELETE" });
      savedRef.current.delete(row.id);
      setRows((current) => current.filter((item) => item.id !== row.id));
      void loadProjects();
    } catch (reason) {
      setRowError(row.id, reason instanceof Error ? reason.message : "Gagal menghapus.");
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number, field: EditableField) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const next = rows[index + 1];
    if (next) {
      focusCell(`${next.id}:${field}`);
    } else {
      event.currentTarget.blur();
      void addRow(field);
    }
  };

  const createProject = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const data = await api<{ project: Project; projects: Project[] }>(
        "/api/finance/projects",
        jsonInit("POST", { name: newProject })
      );
      setProjects(data.projects);
      setProjectId(data.project.id);
      setNewProject(null);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Gagal membuat project.");
    }
  };

  const project = projects.find((item) => item.id === projectId) ?? null;
  const shownRows = useMemo(() => (loadedProjectId === projectId ? rows : []), [loadedProjectId, projectId, rows]);
  const total = useMemo(() => shownRows.reduce((sum, row) => sum + row.amount, 0), [shownRows]);
  const receiptCount = shownRows.reduce((sum, row) => sum + row.receipts.length, 0);
  const receiptRow = rows.find((row) => row.id === receiptRowId) ?? null;

  const exportCsv = () => {
    if (!project) return;
    downloadCsv(`pengeluaran-${project.name.replace(/\s+/g, "-").toLowerCase()}.csv`, [
      ["Tanggal", "Keterangan", "Kategori", "Jumlah (Rp)", "Catatan", "Jumlah nota", "Diinput oleh"],
      ...shownRows.map((row) => [row.date, row.description, row.category, String(row.amount), row.note, String(row.receipts.length), row.createdBy]),
      ["", "TOTAL", "", String(total), "", String(receiptCount), ""],
    ]);
  };

  if (!signedIn) return <div className="min-h-screen bg-slate-50" aria-busy="true" />;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-800">
      <PortalHeader session={session} onLogout={() => void logout().then(() => router.replace("/"))} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Link href="/beranda" className="text-sm font-medium text-slate-500 hover:text-slate-800">← Kembali ke beranda</Link>
        <div className="mt-4">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Keuangan project</h1>
          <p className="mt-1 text-slate-500">Catat pengeluaran dan simpan foto nota. Tiap project terpisah.</p>
        </div>

        <nav className="mt-6 flex gap-2 overflow-x-auto pb-1" aria-label="Daftar project">
          {projects.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setProjectId(item.id)}
              aria-current={item.id === projectId ? "page" : undefined}
              className={`shrink-0 rounded-2xl border px-4 py-2.5 text-left transition ${
                item.id === projectId
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
              }`}
            >
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className={`block text-xs ${item.id === projectId ? "text-slate-300" : "text-slate-500"}`}>
                {formatRupiah(item.total)} · {item.count} baris
              </span>
            </button>
          ))}
          {newProject === null ? (
            <button
              type="button"
              onClick={() => setNewProject("")}
              className="shrink-0 rounded-2xl border border-dashed border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:border-slate-400 hover:text-slate-900"
            >
              + Project baru
            </button>
          ) : (
            <form onSubmit={createProject} className="flex shrink-0 items-center gap-2 rounded-2xl border border-slate-300 bg-white px-2 py-1.5">
              <input
                autoFocus
                value={newProject}
                onChange={(event) => setNewProject(event.target.value)}
                placeholder="Nama project"
                maxLength={80}
                className="w-40 px-2 py-1 text-sm outline-none"
                aria-label="Nama project baru"
              />
              <button type="submit" className="rounded-xl bg-emerald-600 px-3 py-1 text-sm font-semibold text-white hover:bg-emerald-700">Simpan</button>
              <button type="button" onClick={() => setNewProject(null)} className="px-1 text-sm text-slate-500 hover:text-slate-800">Batal</button>
            </form>
          )}
        </nav>

        {error && (
          <p role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error} <button type="button" onClick={() => setError("")} className="ml-2 underline">Tutup</button>
          </p>
        )}

        {project && (
          <section className="mt-6">
            <dl className="grid gap-3 sm:grid-cols-3">
              <SummaryTile label="Total pengeluaran" value={formatRupiah(total)} strong />
              <SummaryTile label="Jumlah transaksi" value={String(shownRows.length)} />
              <SummaryTile label="Nota terlampir" value={String(receiptCount)} />
            </dl>

            <div className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
                <p className="text-sm text-slate-500">Klik sel untuk mengetik. Tersimpan otomatis. Enter pindah ke baris bawah.</p>
                <div className="flex gap-2">
                  <button type="button" onClick={exportCsv} disabled={shownRows.length === 0} className="rounded-full border border-slate-200 px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    Export CSV
                  </button>
                  <button type="button" onClick={() => void addRow()} className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700">
                    + Tambah baris
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="w-10 px-3 py-2.5 text-center">No</th>
                      <th className="w-36 px-3 py-2.5">Tanggal</th>
                      <th className="px-3 py-2.5">Keterangan</th>
                      <th className="w-36 px-3 py-2.5">Kategori</th>
                      <th className="w-40 px-3 py-2.5 text-right">Jumlah (Rp)</th>
                      <th className="w-44 px-3 py-2.5">Catatan</th>
                      <th className="w-24 px-3 py-2.5 text-center">Nota</th>
                      <th className="w-10 px-2 py-2.5" aria-label="Hapus" />
                    </tr>
                  </thead>
                  <tbody>
                    {loadedProjectId !== projectId ? (
                      <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">Memuat...</td></tr>
                    ) : shownRows.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                          Belum ada pengeluaran di {project.name}.{" "}
                          <button type="button" onClick={() => void addRow()} className="font-semibold text-emerald-700 hover:underline">Tambah baris pertama</button>
                        </td>
                      </tr>
                    ) : (
                      shownRows.map((row, index) => (
                        <tr key={row.id} className={`border-t border-slate-100 ${rowErrors[row.id] ? "bg-rose-50/60" : "hover:bg-slate-50/60"}`}>
                          <td className="px-3 text-center text-xs text-slate-400">
                            {savingIds.includes(row.id) ? <span title="Menyimpan">…</span> : index + 1}
                          </td>
                          <td className="p-0">
                            <input
                              type="date"
                              data-cell={`${row.id}:date`}
                              value={row.date}
                              onChange={(event) => editCell(row.id, "date", event.target.value)}
                              onBlur={() => void commitCell(row.id, "date")}
                              onKeyDown={(event) => handleKeyDown(event, index, "date")}
                              className={cellClass}
                              aria-label={`Tanggal baris ${index + 1}`}
                            />
                          </td>
                          <td className="p-0">
                            <input
                              data-cell={`${row.id}:description`}
                              value={row.description}
                              onChange={(event) => editCell(row.id, "description", event.target.value)}
                              onBlur={() => void commitCell(row.id, "description")}
                              onKeyDown={(event) => handleKeyDown(event, index, "description")}
                              placeholder="Contoh: beli mata bor 30 cm"
                              maxLength={300}
                              className={cellClass}
                              aria-label={`Keterangan baris ${index + 1}`}
                            />
                            {rowErrors[row.id] && <p className="px-3 pb-1 text-xs text-rose-600">{rowErrors[row.id]}</p>}
                          </td>
                          <td className="p-0">
                            <input
                              list="expense-categories"
                              data-cell={`${row.id}:category`}
                              value={row.category}
                              onChange={(event) => editCell(row.id, "category", event.target.value)}
                              onBlur={() => void commitCell(row.id, "category")}
                              onKeyDown={(event) => handleKeyDown(event, index, "category")}
                              placeholder="Pilih / ketik"
                              maxLength={60}
                              className={cellClass}
                              aria-label={`Kategori baris ${index + 1}`}
                            />
                          </td>
                          <td className="p-0">
                            <input
                              inputMode="numeric"
                              data-cell={`${row.id}:amount`}
                              value={row.amount ? rupiah.format(row.amount) : ""}
                              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                                editCell(row.id, "amount", Number(event.target.value.replace(/\D/g, "").slice(0, 10)) || 0)
                              }
                              onBlur={() => void commitCell(row.id, "amount")}
                              onKeyDown={(event) => handleKeyDown(event, index, "amount")}
                              placeholder="0"
                              className={`${cellClass} text-right font-mono`}
                              aria-label={`Jumlah baris ${index + 1}`}
                            />
                          </td>
                          <td className="p-0">
                            <input
                              data-cell={`${row.id}:note`}
                              value={row.note}
                              onChange={(event) => editCell(row.id, "note", event.target.value)}
                              onBlur={() => void commitCell(row.id, "note")}
                              onKeyDown={(event) => handleKeyDown(event, index, "note")}
                              maxLength={300}
                              className={cellClass}
                              aria-label={`Catatan baris ${index + 1}`}
                            />
                          </td>
                          <td className="px-2 text-center">
                            <button
                              type="button"
                              onClick={() => setReceiptRowId(row.id)}
                              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                                row.receipts.length ? "bg-sky-50 text-sky-700 hover:bg-sky-100" : "border border-dashed border-slate-300 text-slate-500 hover:border-slate-400"
                              }`}
                            >
                              {row.receipts.length ? `${row.receipts.length} nota` : "+ Nota"}
                            </button>
                          </td>
                          <td className="px-2 text-center">
                            <button
                              type="button"
                              onClick={() => void deleteRow(row)}
                              className="rounded-lg px-1.5 py-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              aria-label={`Hapus baris ${index + 1}`}
                              title="Hapus baris"
                            >
                              ×
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {shownRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                        <td colSpan={4} className="px-3 py-3 text-right">Total</td>
                        <td className="px-3 py-3 text-right font-mono">{rupiah.format(total)}</td>
                        <td colSpan={3} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </section>
        )}

        {projects.length === 0 && !error && (
          <p className="mt-6 rounded-3xl border border-slate-200 bg-white px-6 py-10 text-center text-slate-500">Memuat project...</p>
        )}

        <datalist id="expense-categories">
          {categories.map((category) => <option key={category} value={category} />)}
        </datalist>
      </main>

      <PortalFooter />

      {receiptRow && (
        <ReceiptDialog
          row={receiptRow}
          onClose={() => setReceiptRowId(null)}
          onChange={(receipts) => updateReceipts(receiptRow.id, receipts)}
        />
      )}
    </div>
  );
}

function focusCell(key: string) {
  const cell = document.querySelector<HTMLInputElement>(`[data-cell="${key}"]`);
  cell?.focus();
  cell?.select?.();
  return Boolean(cell);
}

const cellClass =
  "w-full bg-transparent px-3 py-2.5 outline-none placeholder:text-slate-300 focus:bg-emerald-50/60 focus:ring-2 focus:ring-inset focus:ring-emerald-500";

/** Saat satu sel tersimpan, sel lain yang sedang diketik tidak boleh tertimpa nilai dari server. */
function pickUnsaved(current: Expense | undefined, saved: Expense, committed: EditableField) {
  if (!current) return {};
  const keep: Partial<Expense> = {};
  for (const field of columns) {
    if (field !== committed && current[field] !== saved[field]) {
      Object.assign(keep, { [field]: current[field] });
    }
  }
  return keep;
}

function SummaryTile({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`mt-1 font-mono ${strong ? "text-2xl font-bold text-slate-900" : "text-xl font-semibold text-slate-700"}`}>{value}</dd>
    </div>
  );
}

function ReceiptDialog({
  row,
  onClose,
  onChange,
}: {
  row: Expense;
  onClose: () => void;
  onChange: (receipts: Receipt[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setMessage("");
    let receipts = row.receipts;
    for (const original of Array.from(files)) {
      const file = await shrinkImage(original);
      const form = new FormData();
      form.append("expenseId", String(row.id));
      form.append("file", file);
      try {
        const data = await api<{ receipt: Receipt }>("/api/finance/receipts", { method: "POST", body: form });
        receipts = [...receipts, data.receipt];
        onChange(receipts);
      } catch (reason) {
        setMessage(`${original.name}: ${reason instanceof Error ? reason.message : "gagal diunggah"}`);
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const remove = async (receipt: Receipt) => {
    if (!window.confirm(`Hapus nota "${receipt.fileName}"?`)) return;
    try {
      await api(`/api/finance/receipts?id=${receipt.id}`, { method: "DELETE" });
      onChange(row.receipts.filter((item) => item.id !== receipt.id));
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Gagal menghapus nota.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-title"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="receipt-title" className="text-lg font-bold text-slate-900">Nota</h2>
            <p className="text-sm text-slate-500">
              {row.date} · {row.description || "Tanpa keterangan"} · {formatRupiah(row.amount)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-sm text-slate-500 hover:bg-slate-100" aria-label="Tutup">
            Tutup
          </button>
        </div>

        <label className={`mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${busy ? "border-slate-200 text-slate-400" : "border-sky-300 text-sky-700 hover:bg-sky-50"}`}>
          <span className="text-sm font-semibold">{busy ? "Mengunggah..." : "Pilih foto / scan nota"}</span>
          <span className="mt-1 text-xs text-slate-500">JPG, PNG, HEIC, atau PDF · maks 10 MB · bisa pilih beberapa</span>
          <input
            ref={inputRef}
            type="file"
            accept="image/*,application/pdf"
            multiple
            disabled={busy}
            onChange={(event) => void upload(event.target.files)}
            className="sr-only"
          />
        </label>

        {message && <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{message}</p>}

        {row.receipts.length > 0 && (
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {row.receipts.map((receipt) => {
              const url = `/api/finance/receipts?id=${receipt.id}`;
              const previewable = ["image/jpeg", "image/png", "image/webp"].includes(receipt.mimeType);
              return (
                <li key={receipt.id} className="overflow-hidden rounded-2xl border border-slate-200">
                  <a href={url} target="_blank" rel="noreferrer" className="block aspect-[4/3] bg-slate-100">
                    {previewable ? (
                      // eslint-disable-next-line @next/next/no-img-element -- file privat lewat API, bukan aset statis
                      <img src={url} alt={receipt.fileName} className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-sm font-semibold text-slate-500">
                        {receipt.mimeType === "application/pdf" ? "PDF" : "HEIC"}
                      </span>
                    )}
                  </a>
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="truncate text-xs text-slate-600" title={receipt.fileName}>{receipt.fileName}</span>
                    <button type="button" onClick={() => void remove(receipt)} className="shrink-0 text-xs font-semibold text-rose-600 hover:underline">
                      Hapus
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
