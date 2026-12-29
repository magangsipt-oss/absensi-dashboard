"use client";

import { useState, type FormEvent } from "react";
import { UserPlusIcon } from "../_components/portal";

export default function RegularPage() {
  const [name, setName] = useState("");
  const [nim, setNim] = useState("");
  const [nickname, setNickname] = useState("");
  const [email, setEmail] = useState("");
  const [department, setDepartment] = useState("SVM");
  const [templateId, setTemplateId] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");

  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setMessage("");
    setMessageType("");

    try {
      const response = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add",
          name,
          nim,
          nickname,
          email,
          department,
          fingerprintId: templateId ? Number(templateId) : undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || "Gagal menyimpan pendaftaran");

      setMessage(`Pendaftaran berhasil. Data ${name} sudah masuk ke admin dan menunggu tombol Map.`);
      setMessageType("success");
      setName("");
      setNim("");
      setNickname("");
      setEmail("");
      setDepartment("SVM");
      setTemplateId("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal menyimpan pendaftaran");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-12">
      <div className="ui-rise mx-auto max-w-2xl">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow">
              <UserPlusIcon className="h-6 w-6" />
            </span>
            <div>
              <p className="ui-eyebrow">SIPTARA · Pendaftaran</p>
              <h1 className="ui-title mt-0.5">Pendaftaran pegawai</h1>
            </div>
          </div>
          <div className="flex gap-2">
            <a href="/" className="ui-btn-secondary">
              ← Kembali
            </a>
          </div>
        </div>

        <div className="grid gap-6">
          <form onSubmit={handleRegister} className="ui-card space-y-5 p-6 sm:p-8">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Daftar pegawai</h2>
              <p className="mt-1 text-sm text-slate-500">Lengkapi data di bawah ini dengan benar.</p>
            </div>

            <div>
              <label htmlFor="name" className="mb-1.5 block text-sm font-semibold text-slate-700">Nama lengkap</label>
                <input
                  id="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="ui-input"
                  required
                />
              </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="nim" className="mb-1.5 block text-sm font-semibold text-slate-700">NIM</label>
                <input
                  id="nim"
                  value={nim}
                  onChange={(event) => setNim(event.target.value)}
                  placeholder="Contoh: 2201010023"
                  className="ui-input"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={30}
                  pattern="[A-Za-z0-9.\/\-]{3,30}"
                  title="3–30 karakter: huruf, angka, titik, strip, atau garis miring"
                  required
                />
              </div>

              <div>
                <label htmlFor="nickname" className="mb-1.5 block text-sm font-semibold text-slate-700">Nama panggilan</label>
                <input
                  id="nickname"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder="Contoh: Budi"
                  className="ui-input"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-slate-700">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="contoh@email.com"
                className="ui-input"
                required
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="department" className="mb-1.5 block text-sm font-semibold text-slate-700">Departemen</label>
                <select
                  id="department"
                  value={department}
                  onChange={(event) => setDepartment(event.target.value)}
                  className="ui-input"
                >
                  <option value="SVM">SVM</option>
                  <option value="PM">PM</option>
                  <option value="TRL">TRL</option>
                  <option value="K. UNIT">K. UNIT</option>
                  <option value="PROJECT MANAGER">PROJECT MANAGER</option>
                  <option value="UMBRELLA CORPORATION">UMBRELLA CORPORATION</option>
                  <option value="SMKN 2">SMKN 2</option>
                </select>
              </div>

              <div>
                <label htmlFor="templateId" className="mb-1.5 block text-sm font-semibold text-slate-700">
                  ID fingerprint / template ID
                </label>
                <input
                  id="templateId"
                  type="number"
                  min={1}
                  max={127}
                  value={templateId}
                  onChange={(event) => setTemplateId(event.target.value)}
                  placeholder="Contoh: 12"
                  className="ui-input font-mono placeholder:font-sans"
                />
              </div>
            </div>

            <div className="grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <a
                href="tel:083140682041"
                className="ui-btn-secondary py-3"
              >
                HUBUNGI ADMIN
              </a>
              <button
                type="submit"
                disabled={loading}
                className="ui-btn-primary py-3"
              >
                {loading ? "Menyimpan..." : "KIRIM PENDAFTARAN"}
              </button>
            </div>
          </form>
        </div>

        {message && (
          <div
            className={`mt-5 rounded-2xl border px-4 py-3 text-sm font-medium ${
              messageType === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {message}
          </div>
        )}
      </div>
    </main>
  );
}
