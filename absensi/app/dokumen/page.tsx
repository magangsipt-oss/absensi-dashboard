"use client";

import { useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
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

interface Item {
  id: number;
  name: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

/** Satu baris = satu nota, berisi beberapa barang. */
interface Expense {
  id: number;
  projectId: number;
  date: string;
  description: string;
  category: string;
  amount: number;
  note: string;
  createdBy: string;
  items: Item[];
  receipts: Receipt[];
}

/** Barang yang sedang diisi di jendela nota. Qty disimpan sebagai teks supaya "2,5" bisa diketik. */
interface DraftItem {
  key: number;
  name: string;
  quantity: string;
  unitPrice: number;
}

interface Draft {
  date: string;
  description: string;
  category: string;
  note: string;
  items: DraftItem[];
}

const categories = ["Material", "Sewa alat", "Transport", "BBM", "Konsumsi", "Upah", "Lain-lain"];
const rupiah = new Intl.NumberFormat("id-ID");
const qtyFormat = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 3 });
const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const formatRupiah = (value: number) => `Rp ${rupiah.format(value)}`;
const formatDate = (key: string) => dateFormat.format(new Date(`${key}T00:00:00Z`));

let nextKey = 1;
const blankItem = (): DraftItem => ({ key: nextKey++, name: "", quantity: "1", unitPrice: 0 });

const toDraft = (row: Expense | null): Draft =>
  row
    ? {
        date: row.date,
        description: row.description,
        category: row.category,
        note: row.note,
        items: row.items.length
          ? row.items.map((item) => ({ key: nextKey++, name: item.name, quantity: String(item.quantity).replace(".", ","), unitPrice: item.unitPrice }))
          : [blankItem()],
      }
    : { date: getAttendanceDateKey(new Date()), description: "", category: "", note: "", items: [blankItem()] };

/** Qty dari teks ("2,5" atau "2.5"), atau null kalau tidak valid. */
function parseQuantity(text: string) {
  const value = Number(text.trim().replace(",", "."));
  return Number.isFinite(value) && value > 0 ? value : null;
}

const isBlankItem = (item: DraftItem) => !item.name.trim() && !item.unitPrice;
const itemAmount = (item: DraftItem) => {
  const quantity = parseQuantity(item.quantity);
  return quantity === null ? null : Math.round(quantity * item.unitPrice);
};

const draftKey = (draft: Draft) =>
  JSON.stringify({
    ...draft,
    items: draft.items.filter((item) => !isBlankItem(item)).map(({ name, quantity, unitPrice }) => [name.trim(), parseQuantity(quantity), unitPrice]),
  });

/** "2× Semen, 1× Pasir" — ringkasan barang untuk tabel. */
const itemSummary = (items: Item[]) =>
  items.map((item) => (item.quantity === 1 ? item.name : `${qtyFormat.format(item.quantity)}× ${item.name}`)).join(", ");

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

type Dialog = { mode: "new" } | { mode: "edit"; id: number } | null;

export default function FinancePage() {
  const router = useRouter();
  const { session, logout } = useEmployeeSession();
  // Surat / Doc khusus admin.
  const signedIn = session?.admin === true;

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [rows, setRows] = useState<Expense[]>([]);
  const [loadedProjectId, setLoadedProjectId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [newProject, setNewProject] = useState<string | null>(null);
  const [receiptRowId, setReceiptRowId] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [merging, setMerging] = useState(false);

  useEffect(() => {
    if (session && !signedIn) router.replace(session.employee ? "/beranda" : "/");
  }, [session, signedIn, router]);

  const loadProjects = useCallback(async () => {
    const data = await api<{ projects: Project[] }>("/api/finance/projects");
    setProjects(data.projects);
    return data.projects;
  }, []);

  const loadRows = useCallback(async (id: number) => {
    const data = await api<{ expenses: Expense[] }>(`/api/finance/expenses?projectId=${id}`);
    setRows(data.expenses);
    setLoadedProjectId(id);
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
        setExpanded(new Set());
        setSelected(new Set());
        setLoadedProjectId(projectId);
      })
      .catch((reason: Error) => !cancelled && setError(reason.message));
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const toggle = (setter: typeof setExpanded, id: number) =>
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const updateReceipts = (id: number, receipts: Receipt[]) =>
    setRows((current) => current.map((row) => (row.id === id ? { ...row, receipts } : row)));

  const onSaved = (expense: Expense, created: boolean) => {
    setRows((current) =>
      (created ? [...current, expense] : current.map((row) => (row.id === expense.id ? expense : row))).sort(
        (a, b) => a.date.localeCompare(b.date) || a.id - b.id
      )
    );
    setDialog(null);
    setNotice(created ? "Nota ditambahkan." : "Nota disimpan.");
    void loadProjects();
  };

  const deleteRow = async (row: Expense) => {
    const label = row.description || itemSummary(row.items) || `nota tanggal ${formatDate(row.date)}`;
    const extra = [row.items.length ? `${row.items.length} barang` : "", row.receipts.length ? `${row.receipts.length} foto nota` : ""].filter(Boolean).join(" dan ");
    if (!window.confirm(`Hapus nota "${label}"${extra ? ` beserta ${extra}` : ""}?`)) return;
    try {
      await api("/api/finance/expenses?id=" + row.id, { method: "DELETE" });
      setRows((current) => current.filter((item) => item.id !== row.id));
      setSelected((current) => {
        const next = new Set(current);
        next.delete(row.id);
        return next;
      });
      void loadProjects();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Gagal menghapus.");
    }
  };

  const mergeSelected = async () => {
    if (!projectId || selected.size < 2) return;
    const chosen = rows.filter((row) => selected.has(row.id));
    const items = chosen.reduce((sum, row) => sum + row.items.length, 0);
    if (!window.confirm(`Gabungkan ${chosen.length} nota (${items} barang) jadi 1 nota? Tanggal memakai nota paling awal. Foto nota ikut digabung.`)) return;
    setMerging(true);
    try {
      const data = await api<{ id: number }>("/api/finance/expenses/merge", jsonInit("POST", { ids: chosen.map((row) => row.id) }));
      await loadRows(projectId);
      setSelected(new Set());
      setExpanded(new Set([data.id]));
      setNotice(`${chosen.length} nota digabung jadi 1.`);
      void loadProjects();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Gagal menggabungkan.");
    } finally {
      setMerging(false);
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
  const itemCount = shownRows.reduce((sum, row) => sum + row.items.length, 0);
  const receiptCount = shownRows.reduce((sum, row) => sum + row.receipts.length, 0);
  const receiptRow = rows.find((row) => row.id === receiptRowId) ?? null;
  const editRow = dialog?.mode === "edit" ? rows.find((row) => row.id === dialog.id) ?? null : null;
  const allSelected = shownRows.length > 0 && shownRows.every((row) => selected.has(row.id));

  const exportCsv = () => {
    if (!project) return;
    const lines: string[][] = [
      ["No nota", "Tanggal", "Toko / keterangan", "Kategori", "Barang", "Qty", "Harga satuan (Rp)", "Jumlah (Rp)", "Total nota (Rp)", "Catatan", "Foto nota", "Diinput oleh"],
    ];
    shownRows.forEach((row, index) => {
      const items = row.items.length ? row.items : [{ name: "", quantity: 0, unitPrice: 0, amount: 0 }];
      items.forEach((item, itemIndex) =>
        lines.push([
          String(index + 1),
          row.date,
          row.description,
          row.category,
          item.name,
          item.quantity ? String(item.quantity) : "",
          item.quantity ? String(item.unitPrice) : "",
          item.quantity ? String(item.amount) : "",
          itemIndex === 0 ? String(row.amount) : "",
          itemIndex === 0 ? row.note : "",
          itemIndex === 0 ? String(row.receipts.length) : "",
          itemIndex === 0 ? row.createdBy : "",
        ])
      );
    });
    lines.push(["", "", "TOTAL", "", `${itemCount} barang`, "", "", "", String(total), "", String(receiptCount), ""]);
    downloadCsv(`pengeluaran-${project.name.replace(/\s+/g, "-").toLowerCase()}.csv`, lines);
  };

  if (!signedIn) return <div className="min-h-screen" aria-busy="true" />;

  return (
    <PortalShell session={session} onLogout={() => void logout().then(() => router.replace("/"))}>
      <PageHeader
        title="Keuangan project"
        tone="sky"
        icon={<DocumentIcon className="h-7 w-7" />}
        subtitle="Satu baris = satu nota pembelian, berisi semua barangnya. Tiap project terpisah."
      />

      <nav className="ui-rise mt-7 flex gap-2 overflow-x-auto px-0.5 pb-2 pt-1" aria-label="Daftar project">
        {projects.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => item.id !== projectId && setProjectId(item.id)}
            aria-current={item.id === projectId ? "page" : undefined}
            className={`shrink-0 rounded-2xl border px-4 py-3 text-left transition ${
              item.id === projectId
                ? "border-transparent bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-lg shadow-sky-500/25"
                : "border-slate-200 bg-white text-slate-700 shadow-soft hover:-translate-y-0.5 hover:border-slate-300"
            }`}
          >
            <span className="block text-sm font-bold">{item.name}</span>
            <span className={`block text-xs ${item.id === projectId ? "text-sky-100" : "text-slate-500"}`}>
              {formatRupiah(item.total)} · {item.count} nota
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
      {notice && !error && (
        <p role="status" className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice} <button type="button" onClick={() => setNotice("")} className="ml-2 underline">Tutup</button>
        </p>
      )}

      {project && (
        <section className="mt-6">
          <dl className="ui-rise grid gap-4 sm:grid-cols-3">
            <SummaryTile label="Total pengeluaran" value={formatRupiah(total)} strong />
            <SummaryTile label="Jumlah nota" value={String(shownRows.length)} detail={`${itemCount} barang`} />
            <SummaryTile label="Foto nota terlampir" value={String(receiptCount)} />
          </dl>

          <div className="ui-card ui-rise mt-6 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
              {selected.size > 0 ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold text-slate-700">{selected.size} nota dipilih</span>
                  <button
                    type="button"
                    disabled={selected.size < 2 || merging}
                    onClick={() => void mergeSelected()}
                    className="ui-btn-primary rounded-full px-4 py-1.5"
                    title={selected.size < 2 ? "Pilih minimal 2 nota" : undefined}
                  >
                    {merging ? "Menggabung..." : "Gabung jadi 1 nota"}
                  </button>
                  <button type="button" onClick={() => setSelected(new Set())} className="px-2 text-slate-500 hover:text-slate-800">
                    Batal pilih
                  </button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Klik <PencilIcon className="inline h-4 w-4 text-sky-600" /> untuk mengubah nota. Centang beberapa nota untuk menggabungkannya.
                </p>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={exportCsv} disabled={shownRows.length === 0} className="ui-btn-secondary rounded-full px-4 py-2">
                  Export CSV
                </button>
                <button type="button" onClick={() => setDialog({ mode: "new" })} className="ui-btn-primary rounded-full px-4 py-2">
                  + Tambah nota
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] border-collapse text-sm">
                <thead className="whitespace-nowrap bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={() => setSelected(allSelected ? new Set() : new Set(shownRows.map((row) => row.id)))}
                        aria-label="Pilih semua nota"
                        className="h-4 w-4 accent-sky-600"
                      />
                    </th>
                    <th className="w-10 px-2 py-2.5 text-center">No</th>
                    <th className="w-32 px-3 py-2.5">Tanggal</th>
                    <th className="px-3 py-2.5">Rincian nota</th>
                    <th className="w-32 px-3 py-2.5">Kategori</th>
                    <th className="w-36 px-3 py-2.5 text-right">Total (Rp)</th>
                    <th className="w-24 px-3 py-2.5 text-center">Foto</th>
                    <th className="w-24 px-3 py-2.5 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {loadedProjectId !== projectId ? (
                    <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-400">Memuat...</td></tr>
                  ) : shownRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        Belum ada nota di {project.name}.{" "}
                        <button type="button" onClick={() => setDialog({ mode: "new" })} className="font-semibold text-emerald-700 hover:underline">
                          Tambah nota pertama
                        </button>
                      </td>
                    </tr>
                  ) : (
                    shownRows.map((row, index) => {
                      const open = expanded.has(row.id);
                      const checked = selected.has(row.id);
                      return (
                        <Fragment key={row.id}>
                          <tr className={`border-t border-slate-100 align-top ${checked ? "bg-sky-50/70" : "hover:bg-slate-50/70"}`}>
                            <td className="px-3 py-3 text-center">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggle(setSelected, row.id)}
                                aria-label={`Pilih nota ${index + 1}`}
                                className="h-4 w-4 accent-sky-600"
                              />
                            </td>
                            <td className="px-2 py-3 text-center text-xs text-slate-400">{index + 1}</td>
                            <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-700">{formatDate(row.date)}</td>
                            <td className="px-3 py-2.5">
                              <button type="button" onClick={() => toggle(setExpanded, row.id)} className="group block w-full text-left" aria-expanded={open}>
                                {row.description && <span className="block font-semibold text-slate-900">{row.description}</span>}
                                <span className={`block text-slate-600 ${open ? "" : "line-clamp-2"}`}>
                                  {row.items.length ? itemSummary(row.items) : <span className="italic text-slate-400">Belum ada barang</span>}
                                </span>
                                {row.items.length > 0 && (
                                  <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-700 group-hover:underline">
                                    {row.items.length} barang · {open ? "tutup rincian" : "lihat rincian"}
                                    <ChevronIcon className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} />
                                  </span>
                                )}
                              </button>
                              {row.note && <p className="mt-1 text-xs text-slate-500">Catatan: {row.note}</p>}
                            </td>
                            <td className="px-3 py-3">
                              {row.category ? <span className="ui-badge bg-slate-100 text-slate-700">{row.category}</span> : <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">{rupiah.format(row.amount)}</td>
                            <td className="px-2 py-2.5 text-center">
                              <ReceiptButton row={row} onClick={() => setReceiptRowId(row.id)} />
                            </td>
                            <td className="px-2 py-2">
                              <div className="flex justify-center gap-1">
                                <IconButton label={`Edit nota ${index + 1}`} tone="edit" onClick={() => setDialog({ mode: "edit", id: row.id })}>
                                  <PencilIcon className="h-4 w-4" />
                                </IconButton>
                                <IconButton label={`Hapus nota ${index + 1}`} tone="danger" onClick={() => void deleteRow(row)}>
                                  <TrashIcon className="h-4 w-4" />
                                </IconButton>
                              </div>
                            </td>
                          </tr>
                          {open && row.items.length > 0 && (
                            <tr className="bg-slate-50/60">
                              <td colSpan={2} />
                              <td colSpan={5} className="px-3 pb-3 pt-0">
                                <table className="w-full overflow-hidden rounded-xl bg-white text-[13px] ring-1 ring-slate-200">
                                  <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                    <tr>
                                      <th className="px-3 py-1.5">Barang</th>
                                      <th className="w-20 px-3 py-1.5 text-right">Qty</th>
                                      <th className="w-32 px-3 py-1.5 text-right">Harga satuan</th>
                                      <th className="w-32 px-3 py-1.5 text-right">Jumlah</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {row.items.map((item) => (
                                      <tr key={item.id} className="border-t border-slate-100">
                                        <td className="px-3 py-1.5 text-slate-800">{item.name}</td>
                                        <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{qtyFormat.format(item.quantity)}</td>
                                        <td className="px-3 py-1.5 text-right tabular-nums text-slate-600">{rupiah.format(item.unitPrice)}</td>
                                        <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-slate-900">{rupiah.format(item.amount)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                              <td />
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
                {shownRows.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
                      <td colSpan={5} className="px-3 py-3 text-right">
                        Total · {shownRows.length} nota · {itemCount} barang
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold tabular-nums">{rupiah.format(total)}</td>
                      <td colSpan={2} />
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
      {dialog && projectId && (dialog.mode === "new" || editRow) && (
        <NotaDialog
          key={dialog.mode === "edit" ? dialog.id : "new"}
          projectId={projectId}
          expense={editRow}
          onClose={() => setDialog(null)}
          onSaved={onSaved}
        />
      )}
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

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm outline-none transition placeholder:text-slate-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20";

/** Jendela tambah / ubah nota beserta daftar barangnya. */
function NotaDialog({
  projectId,
  expense,
  onClose,
  onSaved,
}: {
  projectId: number;
  expense: Expense | null;
  onClose: () => void;
  onSaved: (expense: Expense, created: boolean) => void;
}) {
  const [initial] = useState(() => toDraft(expense));
  const [draft, setDraft] = useState<Draft>(initial);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const focusKeyRef = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const dirty = draftKey(draft) !== draftKey(initial) || files.length > 0;
  const close = useCallback(() => {
    if (!dirty || window.confirm("Perubahan nota belum disimpan. Tutup dan buang perubahan?")) onClose();
  }, [dirty, onClose]);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !busy) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, busy]);

  // Fokus ke nama barang yang baru ditambahkan.
  useEffect(() => {
    if (focusKeyRef.current === null) return;
    listRef.current?.querySelector<HTMLInputElement>(`[data-item="${focusKeyRef.current}"]`)?.focus();
    focusKeyRef.current = null;
  }, [draft.items]);

  const setField = (field: "date" | "description" | "category" | "note", value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const setItem = (key: number, patch: Partial<DraftItem>) =>
    setDraft((current) => ({ ...current, items: current.items.map((item) => (item.key === key ? { ...item, ...patch } : item)) }));

  const addItem = () => {
    const item = blankItem();
    focusKeyRef.current = item.key;
    setDraft((current) => ({ ...current, items: [...current.items, item] }));
  };

  const removeItem = (key: number) =>
    setDraft((current) => ({ ...current, items: current.items.length > 1 ? current.items.filter((item) => item.key !== key) : [blankItem()] }));

  /** Enter di harga satuan: pindah ke barang berikutnya, atau tambah barang baru di baris terakhir. */
  const onPriceKey = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key !== "Enter" || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const nextItem = draft.items[index + 1];
    if (nextItem) listRef.current?.querySelector<HTMLInputElement>(`[data-item="${nextItem.key}"]`)?.focus();
    else addItem();
  };

  const filled = draft.items.filter((item) => !isBlankItem(item));
  const invalidQty = filled.some((item) => parseQuantity(item.quantity) === null);
  const draftTotal = filled.reduce((sum, item) => sum + (itemAmount(item) ?? 0), 0);

  const save = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (busy) return;
    if (filled.length === 0) return setMessage("Isi minimal satu barang.");
    if (filled.some((item) => !item.name.trim())) return setMessage("Setiap barang yang punya harga harus diberi nama.");
    if (invalidQty) return setMessage("Qty harus angka lebih dari 0.");
    setBusy(true);
    setMessage("");
    try {
      const body = {
        date: draft.date,
        description: draft.description,
        category: draft.category,
        note: draft.note,
        items: filled.map((item) => ({ name: item.name, quantity: item.quantity.replace(",", "."), unitPrice: item.unitPrice })),
      };
      const data = await api<{ expense: Expense }>(
        "/api/finance/expenses",
        expense ? jsonInit("PATCH", { id: expense.id, ...body }) : jsonInit("POST", { projectId, ...body })
      );
      let saved = data.expense;
      const failed: string[] = [];
      for (const original of files) {
        const form = new FormData();
        form.append("expenseId", String(saved.id));
        form.append("file", await shrinkImage(original));
        try {
          const uploaded = await api<{ receipt: Receipt }>("/api/finance/receipts", { method: "POST", body: form });
          saved = { ...saved, receipts: [...saved.receipts, uploaded.receipt] };
        } catch (reason) {
          failed.push(`${original.name}: ${reason instanceof Error ? reason.message : "gagal diunggah"}`);
        }
      }
      if (failed.length) window.alert(`Nota tersimpan, tapi foto gagal diunggah:\n${failed.join("\n")}`);
      onSaved(saved, !expense);
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Gagal menyimpan.");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={() => !busy && close()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="nota-title"
        onSubmit={(event) => void save(event)}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            void save();
          }
        }}
        className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 id="nota-title" className="text-lg font-bold text-slate-900">{expense ? "Ubah nota" : "Tambah nota"}</h2>
            <p className="text-sm text-slate-500">Isi semua barang yang ada di satu nota pembelian.</p>
          </div>
          <button type="button" onClick={close} disabled={busy} className="rounded-full px-3 py-1 text-sm text-slate-500 hover:bg-slate-100">
            Tutup
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <div className="grid gap-3 sm:grid-cols-[150px_1fr_170px]">
            <label className="block text-sm font-semibold text-slate-700">
              Tanggal nota
              <input type="date" required value={draft.date} onChange={(event) => setField("date", event.target.value)} className={`${fieldClass} mt-1.5`} />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Toko / keterangan <span className="font-normal text-slate-400">(opsional)</span>
              <input
                value={draft.description}
                onChange={(event) => setField("description", event.target.value)}
                maxLength={300}
                placeholder="Contoh: Toko Sinar Teknik"
                className={`${fieldClass} mt-1.5`}
                autoFocus={!expense}
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Kategori
              <input
                list="expense-categories"
                value={draft.category}
                onChange={(event) => setField("category", event.target.value)}
                maxLength={60}
                placeholder="Pilih / ketik"
                className={`${fieldClass} mt-1.5`}
              />
            </label>
          </div>

          <div className="mt-6 flex items-end justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Barang di nota ini</h3>
            <span className="text-xs text-slate-400">Enter di harga = barang berikutnya</span>
          </div>
          <div ref={listRef} className="mt-2 overflow-hidden rounded-2xl ring-1 ring-slate-200">
            <div className="hidden grid-cols-[28px_minmax(0,1fr)_76px_130px_110px_36px] gap-2 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
              <span>No</span>
              <span>Nama barang</span>
              <span className="text-right">Qty</span>
              <span className="text-right">Harga satuan</span>
              <span className="text-right">Jumlah</span>
              <span />
            </div>
            {draft.items.map((item, index) => {
              const amount = itemAmount(item);
              const badQty = !isBlankItem(item) && parseQuantity(item.quantity) === null;
              return (
                <div
                  key={item.key}
                  className="grid grid-cols-[76px_minmax(0,1fr)_32px] items-center gap-2 border-t border-slate-100 px-3 py-2 first:border-t-0 sm:grid-cols-[28px_minmax(0,1fr)_76px_130px_110px_36px] sm:first:border-t"
                >
                  <span className="hidden text-center text-xs text-slate-400 sm:block">{index + 1}</span>
                  <input
                    data-item={item.key}
                    value={item.name}
                    onChange={(event) => setItem(item.key, { name: event.target.value })}
                    maxLength={300}
                    placeholder={index === 0 ? "Contoh: Mur FB M12" : "Nama barang"}
                    className={`${fieldClass} col-span-3 sm:col-span-1`}
                    aria-label={`Nama barang ${index + 1}`}
                  />
                  <input
                    inputMode="decimal"
                    value={item.quantity}
                    onChange={(event) => setItem(item.key, { quantity: event.target.value.replace(/[^\d.,]/g, "").slice(0, 12) })}
                    placeholder="1"
                    className={`${fieldClass} text-right tabular-nums ${badQty ? "border-rose-400 bg-rose-50" : ""}`}
                    aria-label={`Qty barang ${index + 1}`}
                  />
                  <input
                    inputMode="numeric"
                    value={item.unitPrice ? rupiah.format(item.unitPrice) : ""}
                    onChange={(event) => setItem(item.key, { unitPrice: Number(event.target.value.replace(/\D/g, "").slice(0, 10)) || 0 })}
                    onKeyDown={(event) => onPriceKey(event, index)}
                    placeholder="0"
                    className={`${fieldClass} text-right tabular-nums`}
                    aria-label={`Harga satuan barang ${index + 1}`}
                  />
                  <span className="hidden text-right text-sm font-semibold tabular-nums text-slate-900 sm:block">
                    {amount === null ? "—" : rupiah.format(amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.key)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Hapus barang ${index + 1}`}
                    title="Hapus barang"
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3 py-2.5">
              <button type="button" onClick={addItem} className="rounded-full px-3 py-1.5 text-sm font-semibold text-sky-700 hover:bg-sky-100">
                + Tambah barang
              </button>
              <span className="text-sm text-slate-600">
                Total nota <b className="ml-1 text-base font-extrabold tabular-nums text-slate-900">{formatRupiah(draftTotal)}</b>
              </span>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-700">
              Catatan <span className="font-normal text-slate-400">(opsional)</span>
              <input value={draft.note} onChange={(event) => setField("note", event.target.value)} maxLength={300} className={`${fieldClass} mt-1.5`} />
            </label>
            <div className="text-sm font-semibold text-slate-700">
              Foto nota
              <label className="mt-1.5 flex cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-sky-300 px-3 py-2 text-sm font-semibold text-sky-700 transition hover:bg-sky-50">
                + Pilih foto / scan
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  onChange={(event) => {
                    const picked = Array.from(event.target.files ?? []);
                    setFiles((current) => [...current, ...picked]);
                    event.target.value = "";
                  }}
                  className="sr-only"
                />
              </label>
              {(expense?.receipts.length ?? 0) > 0 && (
                <p className="mt-1 text-xs font-normal text-slate-500">Sudah ada {expense!.receipts.length} foto. Kelola lewat tombol foto di tabel.</p>
              )}
              {files.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {files.map((file, index) => (
                    <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-normal text-slate-600">
                      <span className="truncate">{file.name}</span>
                      <button type="button" onClick={() => setFiles((current) => current.filter((_, i) => i !== index))} className="font-semibold text-rose-600 hover:underline">
                        Batal
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-3.5 sm:px-6">
          {message ? (
            <p role="alert" className="text-sm font-medium text-rose-600">{message}</p>
          ) : (
            <p className="text-xs text-slate-400">Ctrl + Enter simpan · Esc tutup</p>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={close} disabled={busy} className="ui-btn-secondary">Batal</button>
            <button type="submit" disabled={busy} className="ui-btn-primary">
              {busy ? "Menyimpan..." : expense ? "Simpan nota" : "Tambah nota"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function ReceiptButton({ row, onClick }: { row: Expense; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
        row.receipts.length ? "bg-sky-50 text-sky-700 hover:bg-sky-100" : "border border-dashed border-slate-300 text-slate-500 hover:border-slate-400"
      }`}
    >
      {row.receipts.length ? `${row.receipts.length} foto` : "+ Foto"}
    </button>
  );
}

const iconTone = {
  edit: "text-sky-600 hover:bg-sky-50 hover:text-sky-700",
  danger: "text-slate-400 hover:bg-rose-50 hover:text-rose-600",
};

function IconButton({
  label,
  tone,
  onClick,
  children,
}: {
  label: string;
  tone: keyof typeof iconTone;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${iconTone[tone]}`}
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

function CloseIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function ChevronIcon({ className }: IconProps) {
  return (
    <svg {...iconBase} className={className}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function SummaryTile({ label, value, detail, strong }: { label: string; value: string; detail?: string; strong?: boolean }) {
  return (
    <div className={`rounded-3xl px-5 py-4 ${strong ? "bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-lg shadow-sky-500/25" : "ui-card"}`}>
      <dt className={`text-xs font-semibold uppercase tracking-wide ${strong ? "text-sky-100" : "text-slate-500"}`}>{label}</dt>
      <dd className={`mt-1 tabular-nums ${strong ? "text-3xl font-extrabold" : "text-2xl font-extrabold text-slate-900"}`}>
        {value}
        {detail && <span className="ml-2 text-sm font-semibold text-slate-500">{detail}</span>}
      </dd>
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
    if (!window.confirm(`Hapus foto nota "${receipt.fileName}"?`)) return;
    try {
      await api(`/api/finance/receipts?id=${receipt.id}`, { method: "DELETE" });
      onChange(row.receipts.filter((item) => item.id !== receipt.id));
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Gagal menghapus foto.");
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
            <h2 id="receipt-title" className="text-lg font-bold text-slate-900">Foto nota</h2>
            <p className="text-sm text-slate-500">
              {formatDate(row.date)} · {row.description || itemSummary(row.items) || "Tanpa keterangan"} · {formatRupiah(row.amount)}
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
