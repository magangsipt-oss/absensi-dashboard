"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { DocumentIcon, PageHeader, PortalShell, useEmployeeSession } from "../_components/portal";
import { getAttendanceDateKey } from "../../lib/attendance-calendar";
import { downloadCsv } from "../../lib/download-csv";
import { shrinkImage } from "../../lib/shrink-image";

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
  quantity: number;
  unitPrice: number;
  amount: number;
  note: string;
  createdBy: string;
  receipts: Receipt[];
}

/** Isian baris yang sedang diedit. Qty disimpan sebagai teks supaya "2,5" bisa diketik. */
interface Draft {
  date: string;
  description: string;
  category: string;
  quantity: string;
  unitPrice: number;
  note: string;
}

const categories = ["Material", "Sewa alat", "Transport", "BBM", "Konsumsi", "Upah", "Lain-lain"];
const rupiah = new Intl.NumberFormat("id-ID");
const qtyFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 });
const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const formatRupiah = (value: number) => `Rp ${rupiah.format(value)}`;
const formatDate = (key: string) => dateFormat.format(new Date(`${key}T00:00:00Z`));

const toDraft = (row: Expense): Draft => ({
  date: row.date,
  description: row.description,
  category: row.category,
  quantity: String(row.quantity).replace(".", ","),
  unitPrice: row.unitPrice,
  note: row.note,
});

/** Qty dari teks ("2,5" atau "2.5"), atau null kalau tidak valid. */
function parseQuantity(text: string) {
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) && value > 0 ? value : null;
}

const sameDraft = (a: Draft, b: Draft) =>
  a.date === b.date &&
  a.description === b.description &&
  a.category === b.category &&
  parseQuantity(a.quantity) === parseQuantity(b.quantity) &&
  a.unitPrice === b.unitPrice &&
  a.note === b.note;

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

export default function FinancePage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  // Surat / Doc khusus admin.
  const signedIn = session?.admin === true;

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [rows, setRows] = useState<Expense[]>([]);
  const [loadedProjectId, setLoadedProjectId] = useState<number | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [newProject, setNewProject] = useState<string | null>(null);
  const [receiptRowId, setReceiptRowId] = useState<number | null>(null);

  // Hanya satu baris yang bisa diedit sekaligus. Baris lain terkunci sampai tombol ✎ ditekan.
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  /** Baris yang baru dibuat lewat "Tambah baris": kalau dibatalkan dalam keadaan kosong, dihapus lagi. */
  const newRowIdRef = useRef<number | null>(null);
  const focusAfterRenderRef = useRef(false);

  useEffect(() => {
    if (session && !signedIn) router.replace(session.employee ? "/beranda" : "/");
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
        setRows(data.expenses);
        setRowErrors({});
        setEditingId(null);
        setDraft(null);
        newRowIdRef.current = null;
        setLoadedProjectId(projectId);
      })
      .catch((reason: Error) => !cancelled && setError(reason.message));
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  // Setelah tombol ✎ / Tambah baris, fokus ke kolom keterangan baris itu.
  useEffect(() => {
    if (!focusAfterRenderRef.current || editingId === null) return;
    const cell = document.querySelector<HTMLInputElement>(`[data-cell="${editingId}:description"]`);
    if (cell) {
      cell.focus();
      focusAfterRenderRef.current = false;
    }
  }, [editingId, rows]);

  const setRowError = (id: number, message: string | null) =>
    setRowErrors((current) => {
      const next = { ...current };
      if (message) next[id] = message;
      else delete next[id];
      return next;
    });

  const updateReceipts = (id: number, receipts: Receipt[]) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, receipts } : row)));

  const editingRow = rows.find((row) => row.id === editingId) ?? null;
  const dirty = Boolean(editingRow && draft && !sameDraft(draft, toDraft(editingRow)));

  /** Tutup mode edit. Baris baru yang masih kosong dihapus lagi. */
  const closeEdit = async () => {
    const id = editingId;
    const row = rows.find((item) => item.id === id);
    setEditingId(null);
    setDraft(null);
    if (id === null) return;
    setRowError(id, null);
    if (id === newRowIdRef.current && row && !row.description && row.unitPrice === 0 && row.receipts.length === 0) {
      setRows((current) => current.filter((item) => item.id !== id));
      await api(`/api/finance/expenses?id=${id}`, { method: "DELETE" }).catch(() => null);
      void loadProjects();
    }
    newRowIdRef.current = null;
  };

  /** Boleh meninggalkan baris yang sedang diedit? Tanya dulu kalau ada perubahan. */
  const confirmLeave = () => !dirty || window.confirm("Perubahan di baris yang sedang diedit belum disimpan. Buang perubahan?");

  const startEdit = async (row: Expense) => {
    if (editingId === row.id) return;
    if (!confirmLeave()) return;
    await closeEdit();
    setEditingId(row.id);
    setDraft(toDraft(row));
    focusAfterRenderRef.current = true;
  };

  const saveEdit = async () => {
    if (editingId === null || !draft) return;
    if (parseQuantity(draft.quantity) === null) {
      setRowError(editingId, "Qty harus angka lebih dari 0.");
      return;
    }
    setSaving(true);
    try {
      const data = await api<{ expense: Expense }>(
        "/api/finance/expenses",
        jsonInit("PATCH", { id: editingId, ...draft, quantity: draft.quantity.replace(",", ".") })
      );
      setRows((current) => current.map((row) => (row.id === data.expense.id ? data.expense : row)));
      setRowError(editingId, null);
      setEditingId(null);
      setDraft(null);
      newRowIdRef.current = null;
      void loadProjects();
    } catch (reason) {
      setRowError(editingId, reason instanceof Error ? reason.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  const addRow = async () => {
    if (!projectId || !confirmLeave()) return;
    await closeEdit();
    try {
      const data = await api<{ expense: Expense }>(
        "/api/finance/expenses",
        jsonInit("POST", { projectId, date: getAttendanceDateKey(new Date()) })
      );
      setRows((current) => [...current, data.expense]);
      newRowIdRef.current = data.expense.id;
      setEditingId(data.expense.id);
      setDraft(toDraft(data.expense));
      focusAfterRenderRef.current = true;
      void loadProjects();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Gagal menambah baris.");
    }
  };

  const deleteRow = async (row: Expense) => {
    const label = row.description || `baris tanggal ${formatDate(row.date)}`;
    if (!window.confirm(`Hapus "${label}"${row.receipts.length ? ` beserta ${row.receipts.length} nota` : ""}?`)) return;
    try {
      await api("/api/finance/expenses?id=" + row.id, { method: "DELETE" });
      setRows((current) => current.filter((item) => item.id !== row.id));
      void loadProjects();
    } catch (reason) {
      setRowError(row.id, reason instanceof Error ? reason.message : "Gagal menghapus.");
    }
  };

  const handleEditKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void saveEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      if (confirmLeave()) void closeEdit();
    }
  };

  const changeDraft = (field: keyof Draft, value: string | number) =>
    setDraft((current) => (current ? { ...current, [field]: value } : current));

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

  const selectProject = (id: number) => {
    if (id === projectId || !confirmLeave()) return;
    setProjectId(id);
  };

  const project = projects.find((item) => item.id === projectId) ?? null;
  const shownRows = useMemo(() => (loadedProjectId === projectId ? rows : []), [loadedProjectId, projectId, rows]);
  const total = useMemo(() => shownRows.reduce((sum, row) => sum + row.amount, 0), [shownRows]);
  const receiptCount = shownRows.reduce((sum, row) => sum + row.receipts.length, 0);
  const receiptRow = rows.find((row) => row.id === receiptRowId) ?? null;

  const draftQuantity = draft ? parseQuantity(draft.quantity) : null;
  const draftAmount = draft && draftQuantity !== null ? Math.round(draftQuantity * draft.unitPrice) : null;
  // Total ikut berubah selama mengetik, supaya terlihat efeknya sebelum disimpan.
  const liveTotal = editingRow && draftAmount !== null ? total - editingRow.amount + draftAmount : total;

  const exportCsv = () => {
    if (!project) return;
    downloadCsv(`pengeluaran-${project.name.replace(/\s+/g, "-").toLowerCase()}.csv`, [
      ["Tanggal", "Keterangan", "Kategori", "Qty", "Harga satuan (Rp)", "Jumlah (Rp)", "Catatan", "Jumlah nota", "Diinput oleh"],
      ...shownRows.map((row) => [
        row.date,
        row.description,
        row.category,
        String(row.quantity),
        String(row.unitPrice),
        String(row.amount),
        row.note,
        String(row.receipts.length),
        row.createdBy,
      ]),
      ["", "TOTAL", "", "", "", String(total), "", String(receiptCount), ""],
    ]);
  };

  if (!signedIn) return <div className="min-h-screen" aria-busy="true" />;

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
        <PageHeader
          title="Keuangan project"
          tone="sky"
          icon={<DocumentIcon className="h-7 w-7" />}
          subtitle="Catat pengeluaran dan simpan foto nota. Tiap project terpisah."
        />

        <nav className="ui-rise mt-7 flex gap-2 overflow-x-auto px-0.5 pb-2 pt-1" aria-label="Daftar project">
          {projects.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectProject(item.id)}
              aria-current={item.id === projectId ? "page" : undefined}
              className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition ${
                item.id === projectId
                  ? "border-transparent bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-lg shadow-sky-500/25"
                  : "border-slate-200 bg-white text-slate-700 shadow-soft hover:-translate-y-0.5 hover:border-slate-300"
              }`}
            >
              <span className="block text-sm font-bold">{item.name}</span>
              <span className={`block text-xs ${item.id === projectId ? "text-sky-100" : "text-slate-500"}`}>
                {formatRupiah(item.total)} · {item.count} baris
              </span>
            </button>
          ))}
          {newProject === null ? (
            <button
              type="button"
              onClick={() => setNewProject("")}
              className="shrink-0 rounded-2xl border-2 border-dashed border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:border-sky-400 hover:bg-sky-50 hover:text-sky-700"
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
              <button type="submit" className="ui-btn-primary px-3 py-1.5">Simpan</button>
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
            <dl className="ui-rise grid gap-4 sm:grid-cols-3">
              <SummaryTile label="Total pengeluaran" value={formatRupiah(total)} strong />
              <SummaryTile label="Jumlah transaksi" value={String(shownRows.length)} />
              <SummaryTile label="Nota terlampir" value={String(receiptCount)} />
            </dl>

            <div className="ui-card ui-rise mt-6 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
                <p className="flex items-center gap-1.5 text-sm text-slate-500">
                  Klik <PencilIcon className="inline h-4 w-4 text-sky-600" /> untuk mengubah baris. Enter simpan · Esc batal.
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={exportCsv} disabled={shownRows.length === 0} className="ui-btn-secondary rounded-full px-4 py-2">
                    Export CSV
                  </button>
                  <button type="button" onClick={() => void addRow()} className="ui-btn-primary rounded-full px-4 py-2">
                    + Tambah baris
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1100px] border-collapse text-sm">
                  <thead className="whitespace-nowrap bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="w-10 px-3 py-2.5 text-center">No</th>
                      <th className="w-40 px-3 py-2.5">Tanggal</th>
                      <th className="min-w-[200px] px-3 py-2.5">Keterangan</th>
                      <th className="w-36 px-3 py-2.5">Kategori</th>
                      <th className="w-20 px-3 py-2.5 text-right">Qty</th>
                      <th className="w-36 px-3 py-2.5 text-right">Harga satuan</th>
                      <th className="w-36 px-3 py-2.5 text-right">Jumlah (Rp)</th>
                      <th className="w-40 px-3 py-2.5">Catatan</th>
                      <th className="w-24 px-3 py-2.5 text-center">Nota</th>
                      <th className="w-24 px-3 py-2.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadedProjectId !== projectId ? (
                      <tr><td colSpan={10} className="px-4 py-10 text-center text-slate-400">Memuat...</td></tr>
                    ) : shownRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                          Belum ada pengeluaran di {project.name}.{" "}
                          <button type="button" onClick={() => void addRow()} className="font-semibold text-emerald-700 hover:underline">Tambah baris pertama</button>
                        </td>
                      </tr>
                    ) : (
                      shownRows.map((row, index) =>
                        row.id === editingId && draft ? (
                          <tr key={row.id} className="border-t border-sky-200 bg-sky-50/60 ring-2 ring-inset ring-sky-300">
                            <td className="px-3 text-center text-xs font-bold text-sky-700">{index + 1}</td>
                            <td className="p-1">
                              <input type="date" value={draft.date} onChange={(event) => changeDraft("date", event.target.value)} onKeyDown={handleEditKey} className={editClass} aria-label="Tanggal" />
                            </td>
                            <td className="p-1">
                              <input
                                data-cell={`${row.id}:description`}
                                value={draft.description}
                                onChange={(event) => changeDraft("description", event.target.value)}
                                onKeyDown={handleEditKey}
                                placeholder="Contoh: beli mata bor 30 cm"
                                maxLength={300}
                                className={editClass}
                                aria-label="Keterangan"
                              />
                              {rowErrors[row.id] && <p className="px-1 pt-1 text-xs font-medium text-rose-600">{rowErrors[row.id]}</p>}
                            </td>
                            <td className="p-1">
                              <input list="expense-categories" value={draft.category} onChange={(event) => changeDraft("category", event.target.value)} onKeyDown={handleEditKey} placeholder="Pilih / ketik" maxLength={60} className={editClass} aria-label="Kategori" />
                            </td>
                            <td className="p-1">
                              <input
                                inputMode="decimal"
                                value={draft.quantity}
                                onChange={(event) => changeDraft("quantity", event.target.value.replace(/[^\d.,]/g, "").slice(0, 12))}
                                onKeyDown={handleEditKey}
                                placeholder="1"
                                className={`${editClass} text-right tabular-nums ${draftQuantity === null ? "border-rose-400 bg-rose-50" : ""}`}
                                aria-label="Qty"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                inputMode="numeric"
                                value={draft.unitPrice ? rupiah.format(draft.unitPrice) : ""}
                                onChange={(event) => changeDraft("unitPrice", Number(event.target.value.replace(/\D/g, "").slice(0, 10)) || 0)}
                                onKeyDown={handleEditKey}
                                placeholder="0"
                                className={`${editClass} text-right tabular-nums`}
                                aria-label="Harga satuan"
                              />
                            </td>
                            <td className="px-3 text-right font-bold tabular-nums text-sky-800">
                              {draftAmount === null ? "—" : rupiah.format(draftAmount)}
                            </td>
                            <td className="p-1">
                              <input value={draft.note} onChange={(event) => changeDraft("note", event.target.value)} onKeyDown={handleEditKey} maxLength={300} className={editClass} aria-label="Catatan" />
                            </td>
                            <td className="px-2 text-center">
                              <ReceiptButton row={row} onClick={() => setReceiptRowId(row.id)} />
                            </td>
                            <td className="px-2">
                              <div className="flex justify-center gap-1">
                                <IconButton label="Simpan" tone="save" disabled={saving} onClick={() => void saveEdit()}>
                                  <CheckIcon className="h-4 w-4" />
                                </IconButton>
                                <IconButton label="Batal" tone="neutral" disabled={saving} onClick={() => confirmLeave() && void closeEdit()}>
                                  <CloseIcon className="h-4 w-4" />
                                </IconButton>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          <tr key={row.id} className={`group border-t border-slate-100 align-top ${rowErrors[row.id] ? "bg-rose-50/60" : "hover:bg-slate-50/70"}`}>
                            <td className="px-3 py-3 text-center text-xs text-slate-400">{index + 1}</td>
                            <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-700">{formatDate(row.date)}</td>
                            <td className="px-3 py-3">
                              {row.description ? (
                                <span className="font-medium text-slate-900">{row.description}</span>
                              ) : (
                                <span className="italic text-slate-400">Belum diisi</span>
                              )}
                              {rowErrors[row.id] && <p className="pt-1 text-xs font-medium text-rose-600">{rowErrors[row.id]}</p>}
                            </td>
                            <td className="px-3 py-3">
                              {row.category ? <span className="ui-badge bg-slate-100 text-slate-700">{row.category}</span> : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-slate-700">{qtyFormat.format(row.quantity)}</td>
                            <td className="px-3 py-3 text-right tabular-nums text-slate-700">{rupiah.format(row.unitPrice)}</td>
                            <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">{rupiah.format(row.amount)}</td>
                            <td className="px-3 py-3 text-slate-500">{row.note || <span className="text-slate-300">—</span>}</td>
                            <td className="px-2 py-2.5 text-center">
                              <ReceiptButton row={row} onClick={() => setReceiptRowId(row.id)} />
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex justify-center gap-1">
                                <IconButton label={`Edit baris ${index + 1}`} tone="edit" onClick={() => void startEdit(row)}>
                                  <PencilIcon className="h-4 w-4" />
                                </IconButton>
                                <IconButton label={`Hapus baris ${index + 1}`} tone="danger" onClick={() => void deleteRow(row)}>
                                  <TrashIcon className="h-4 w-4" />
                                </IconButton>
                              </div>
                            </td>
                          </tr>
                        )
                      )
                    )}
                  </tbody>
                  {shownRows.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                        <td colSpan={6} className="px-3 py-3 text-right">Total</td>
                        <td className="px-3 py-3 text-right font-extrabold tabular-nums">{rupiah.format(liveTotal)}</td>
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
      {receiptRow && (
        <ReceiptDialog
          row={receiptRow}
          onClose={() => setReceiptRowId(null)}
          onChange={(receipts) => updateReceipts(receiptRow.id, receipts)}
        />
      )}
    </PortalShell>
  );
}

const editClass =
  "w-full rounded-lg border border-sky-200 bg-white px-2.5 py-2 outline-none transition placeholder:text-slate-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20";

function ReceiptButton({ row, onClick }: { row: Expense; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
        row.receipts.length ? "bg-sky-50 text-sky-700 hover:bg-sky-100" : "border border-dashed border-slate-300 text-slate-500 hover:border-slate-400"
      }`}
    >
      {row.receipts.length ? `${row.receipts.length} nota` : "+ Nota"}
    </button>
  );
}

const iconTone = {
  edit: "text-sky-600 hover:bg-sky-50 hover:text-sky-700",
  danger: "text-slate-400 hover:bg-rose-50 hover:text-rose-600",
  save: "bg-emerald-600 text-white shadow-sm hover:bg-emerald-700",
  neutral: "bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-800",
};

function IconButton({
  label,
  tone,
  disabled,
  onClick,
  children,
}: {
  label: string;
  tone: keyof typeof iconTone;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition disabled:opacity-50 ${iconTone[tone]}`}
    >
      {children}
    </button>
  );
}

type IconProps = { className?: string };
const iconBase = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  viewBox: "0 0 24 24",
  "aria-hidden": true,
};

function PencilIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </svg>
  );
}

function TrashIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}

function CheckIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function CloseIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function SummaryTile({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-3xl px-5 py-4 ${strong ? "bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-lg shadow-sky-500/25" : "ui-card"}`}>
      <dt className={`text-xs font-semibold uppercase tracking-wide ${strong ? "text-sky-100" : "text-slate-500"}`}>{label}</dt>
      <dd className={`mt-1 tabular-nums ${strong ? "text-3xl font-extrabold" : "text-2xl font-extrabold text-slate-900"}`}>{value}</dd>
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
