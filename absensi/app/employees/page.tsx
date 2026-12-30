"use client";

import { useEffect, useState, type FormEvent } from "react";
import { UserPlusIcon } from "../_components/portal";

interface Employee {
  id: number;
  name: string;
  email: string;
  department: string;
  hasOwnPassword?: boolean;
  createdAt: string;
}

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formDepartment, setFormDepartment] = useState("Spm");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  const fetchEmployees = async () => {
    try {
      setError("");
      const response = await fetch("/api/employees");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal memuat data pegawai");
      if (!Array.isArray(data.employees)) {
        throw new Error("Respons server tidak berisi daftar pegawai yang valid.");
      }
      setEmployees(data.employees);
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data");
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (editingId) {
        // Update existing employee (future feature)
        // For now, we'll just add new
        throw new Error("Edit feature belum tersedia");
      }

      const response = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          name: formName,
          email: formEmail,
          department: formDepartment,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Gagal menyimpan data");
      }

      const data = await response.json();
      if (Array.isArray(data.employees)) setEmployees(data.employees);
      else await fetchEmployees();
      setFormName("");
      setFormEmail("");
      setFormDepartment("Spm");
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data");
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (emp: Employee) => {
    if (!confirm(`Reset password ${emp.name}? Dia akan masuk lagi dengan email atau nama panggilan.`)) return;
    try {
      setError("");
      const response = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resetPassword", employeeId: emp.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Gagal mereset password");
      setEmployees(data.employees || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mereset password");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Hapus pegawai ini beserta relasi mapping fingerprint-nya?")) return;

    try {
      setError("");
      const response = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          id,
          confirmation: "DELETE_EMPLOYEE",
        }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Gagal menghapus pegawai");
      }
      const data = await response.json();
      setEmployees(data.employees || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mb-4 inline-block h-10 w-10 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-600"></div>
          <p className="text-sm font-medium text-slate-500">Memuat data pegawai...</p>
        </div>
      </div>
    );
  }

  const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

  return (
    <div className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-10">
      <main className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <section className="ui-card ui-rise p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="ui-eyebrow">SIPTARA · Admin</p>
              <h1 className="ui-title mt-1">Manajemen Pegawai</h1>
              <p className="ui-subtitle">Tambah, edit, dan kelola data pegawai</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a href="/" className="ui-btn-secondary">
                ← Kembali ke Dashboard
              </a>
              <a href="/admin" className="ui-btn-secondary">
                Admin Panel
              </a>
            </div>
          </div>
        </section>

        {/* Error Alert */}
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">
            {error}
          </div>
        )}

        {/* Add Form */}
        {!showForm ? (
          <button onClick={() => setShowForm(true)} className="ui-btn-primary px-5 py-3">
            <UserPlusIcon className="h-5 w-5" />
            Tambah Pegawai
          </button>
        ) : (
          <div className="ui-card ui-rise p-6 sm:p-7">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                <UserPlusIcon className="h-5 w-5" />
              </span>
              <h2 className="text-lg font-bold text-slate-900">Tambah Pegawai Baru</h2>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Nama Lengkap *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="ui-input"
                  />
                </div>

                <div>
                  <label className={labelClass}>Email *</label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="Contoh: budi@example.com"
                    className="ui-input"
                  />
                </div>
              </div>

              <div>
                <label className={labelClass}>Departemen *</label>
                <select
                  value={formDepartment}
                  onChange={(e) => setFormDepartment(e.target.value)}
                  className="ui-input"
                >
                  <option value="Spm">Spm</option>
                  <option value="Mesin">Mesin</option>
                  <option value="Trl">Trl</option>
                  <option value="Project manager">Project manager</option>
                  <option value="K.unit">K.unit</option>
                  <option value="Smk2">Smk2</option>
                </select>
              </div>

              <div className="flex gap-3 border-t border-slate-100 pt-5">
                <button type="submit" disabled={busy} className="ui-btn-primary flex-1">
                  {busy ? "Menyimpan..." : "Simpan"}
                </button>
                <button type="button" onClick={() => setShowForm(false)} className="ui-btn-secondary">
                  Batal
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Employees List */}
        <section className="ui-card overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-6 py-5">
            <div>
              <p className="ui-eyebrow">Data pegawai</p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                Daftar Pegawai <span className="font-mono text-slate-400">({employees.length})</span>
              </h2>
            </div>
          </div>

          {employees.length === 0 ? (
            <div className="border-t border-slate-100 px-6 py-12 text-center">
              <p className="text-sm text-slate-500">Belum ada pegawai terdaftar</p>
            </div>
          ) : (
            <div className="overflow-x-auto border-t border-slate-100">
              <table className="ui-table min-w-[680px]">
                <thead>
                  <tr>
                    <th className="w-14">No</th>
                    <th>Nama</th>
                    <th>Email</th>
                    <th>Departemen</th>
                    <th>Bergabung</th>
                    <th className="text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp, idx) => (
                    <tr key={emp.id}>
                      <td className="font-mono text-xs text-slate-400!">{idx + 1}</td>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 text-xs font-bold text-emerald-700">
                            {emp.name.charAt(0).toUpperCase()}
                          </span>
                          <span>
                            <span className="block font-semibold text-slate-900">{emp.name}</span>
                            {emp.hasOwnPassword && <span className="text-[11px] font-medium text-slate-500">🔑 Password sendiri</span>}
                          </span>
                        </div>
                      </td>
                      <td className="text-slate-500!">{emp.email}</td>
                      <td>
                        <span className="ui-badge bg-slate-100 text-slate-600">{emp.department}</span>
                      </td>
                      <td className="whitespace-nowrap font-mono text-xs text-slate-500!">
                        {new Date(emp.createdAt).toLocaleDateString("id-ID", { timeZone: "Asia/Makassar" })}
                      </td>
                      <td className="whitespace-nowrap text-center">
                        {emp.hasOwnPassword && (
                          <button
                            onClick={() => handleResetPassword(emp)}
                            className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                          >
                            Reset password
                          </button>
                        )}
                        <button
                          onClick={() => handleDelete(emp.id)}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Info Card */}
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/80 p-5 text-sm text-amber-900">
          <p className="font-bold">Tips</p>
          <ul className="ml-4 mt-2 list-disc space-y-1 text-amber-900/80">
            <li>Email harus unik untuk setiap pegawai</li>
            <li>Semua field wajib diisi</li>
            <li>Data akan tersimpan ke MySQL secara otomatis</li>
            <li>Gunakan halaman ini untuk manajemen data pegawai</li>
          </ul>
        </div>
      </main>
    </div>
  );
}
