"use client";

import { useEffect, useState, type FormEvent } from "react";
import { loginAdmin } from "../../lib/admin-login-client";
import { FingerprintIcon, ShieldIcon } from "../_components/portal";

interface SerialConfig {
  portPath: string;
  baudRate: number;
  deviceName: string;
  isActive: boolean;
  status: string;
  lastChecked?: string;
}

export default function SerialSettings() {
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [config, setConfig] = useState<SerialConfig>({
    portPath: "COM7",
    baudRate: 115200,
    deviceName: "Arduino Fingerprint",
    isActive: false,
    status: "Unknown",
  });

  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [fingerprintId, setFingerprintId] = useState("");
  const [storedFingerprintIds, setStoredFingerprintIds] = useState<number[]>([]);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");

  useEffect(() => {
    setAuthenticated(window.localStorage.getItem("admin_authenticated") === "true");
    setAuthReady(true);
  }, []);

  const handleAdminLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const loginError = await loginAdmin(password);
    if (loginError) {
      setAuthError(loginError);
      return;
    }
    setAuthenticated(true);
    setAuthError("");
  };

  // Load current config on mount
  useEffect(() => {
    if (!authenticated) return;
    const fetchConfig = async () => {
      try {
        const response = await fetch("/api/serial-config");
        if (response.ok) {
          const text = await response.text();
          if (text) {
            const data = JSON.parse(text);
            setConfig(data);
          }
        }
      } catch (error) {
        console.error("Error loading config:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchConfig();
  }, [authenticated]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setConfig((prev) => ({
      ...prev,
      [name]:
        name === "baudRate" ? parseInt(value, 10) : value,
    }));
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setMessage("");

    try {
      const response = await fetch("/api/serial-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "testConnection",
          portPath: config.portPath,
          baudRate: config.baudRate,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      const text = await response.text();
      if (!text) {
        throw new Error("Empty response from server");
      }

      const data = JSON.parse(text);

      if (data.success) {
        setMessageType("success");
        setMessage(`✅ ${data.status} - Port terhubung dengan baik`);
      } else {
        setMessageType("error");
        setMessage(`❌ ${data.status}`);
      }
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Gagal melakukan test koneksi"
      );
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");

    try {
      const response = await fetch("/api/serial-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateConfig",
          portPath: config.portPath,
          baudRate: config.baudRate,
          deviceName: config.deviceName,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      const text = await response.text();
      if (!text) {
        throw new Error("Empty response from server");
      }

      const data = JSON.parse(text);

      if (data.success) {
        setConfig(data.config);
        setMessageType("success");
        setMessage(`✅ ${data.message}`);
      } else {
        setMessageType("error");
        setMessage(data.error || "Gagal menyimpan konfigurasi");
      }
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Gagal menyimpan konfigurasi"
      );
    }
  };

  const handleDeleteFingerprint = async () => {
    const templateId = Number(fingerprintId);
    if (!Number.isInteger(templateId) || templateId < 1 || templateId > 127) {
      setMessageType("error");
      setMessage("Masukkan ID fingerprint antara 1 sampai 127.");
      return;
    }
    if (!window.confirm(`Hapus fingerprint ID ${templateId} dari ESP32?`)) return;

    setDeleting(true);
    setMessage("");
    try {
      const response = await fetch("/api/serial-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deleteFingerprintWifi", templateId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal menghapus fingerprint");
      setMessageType("success");
      setMessage(`Fingerprint ID ${templateId} berhasil dihapus dari ESP32.`);
      setFingerprintId("");
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Gagal menghapus fingerprint");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAllFingerprints = async () => {
    if (!window.confirm("Hapus SEMUA fingerprint yang tersimpan di ESP32? Tindakan ini tidak dapat dibatalkan.")) return;

    setDeleting(true);
    setMessage("");
    try {
      const response = await fetch("/api/serial-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deleteAllFingerprintsWifi" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal menghapus semua fingerprint");
      setMessageType("success");
      setMessage("Semua fingerprint di ESP32 berhasil dihapus.");
      setFingerprintId("");
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Gagal menghapus semua fingerprint");
    } finally {
      setDeleting(false);
    }
  };

  const handleListFingerprints = async () => {
    setTesting(true);
    setMessage("");
    try {
      const response = await fetch("/api/serial-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "listFingerprintsWifi" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal membaca ID fingerprint");
      setStoredFingerprintIds(data.ids || []);
      setMessageType("success");
      setMessage(`${(data.ids || []).length} ID fingerprint ditemukan di ESP32.`);
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "Gagal membaca ID fingerprint");
    } finally {
      setTesting(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 p-6 text-sm text-slate-500">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
        Memuat...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-10 text-slate-800">
        <div className="ui-rise w-full max-w-md">
          <div className="mb-6 flex flex-col items-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow">
              <ShieldIcon className="h-7 w-7" />
            </span>
            <p className="ui-eyebrow mt-5">SIPTARA · Admin</p>
            <h1 className="ui-title mt-1.5">Akses konfigurasi perangkat</h1>
            <p className="ui-subtitle">Masukkan password admin untuk membuka pengaturan serial dan fingerprint ESP32.</p>
          </div>
          <form onSubmit={handleAdminLogin} className="ui-card space-y-4 p-6 sm:p-8">
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password admin"
              className="ui-input"
            />
            {authError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">{authError}</p>
            )}
            <button type="submit" className="ui-btn-primary w-full py-3 text-[15px]">
              Masuk
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
        Memuat konfigurasi...
      </div>
    );
  }

  const labelClass = "mb-1.5 block text-sm font-semibold text-slate-700";

  return (
    <div className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-10">
      <div className="ui-card ui-rise mx-auto max-w-2xl p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow">
            <FingerprintIcon className="h-6 w-6" />
          </span>
          <div>
            <p className="ui-eyebrow">Perangkat</p>
            <h2 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">Konfigurasi Arduino Serial</h2>
          </div>
        </div>

        {/* Status Card */}
        <div
          className={`mb-6 flex items-start gap-3 rounded-2xl border p-4 ${
            config.isActive
              ? "border-emerald-200 bg-emerald-50"
              : "border-amber-200 bg-amber-50"
          }`}
        >
          <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${config.isActive ? "bg-emerald-500" : "bg-amber-500"}`} aria-hidden />
          <div>
            <div className="text-base font-bold text-slate-900">Status: {config.status}</div>
            {config.lastChecked && (
              <div className="mt-0.5 text-sm text-slate-600">
                Terakhir cek: <span className="font-mono">{new Date(config.lastChecked).toLocaleString("id-ID")}</span>
              </div>
            )}
          </div>
        </div>

        {/* Message */}
        {message && (
          <div
            className={`mb-6 rounded-2xl border px-4 py-3 text-sm font-medium ${
              messageType === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {message}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>
              Serial Port (COM7, /dev/ttyUSB0, etc)
            </label>
            <input
              type="text"
              name="portPath"
              value={config.portPath}
              onChange={handleInputChange}
              className="ui-input font-mono"
              placeholder="COM7"
            />
          </div>

          <div>
            <label className={labelClass}>
              Baud Rate
            </label>
            <select
              name="baudRate"
              value={config.baudRate}
              onChange={handleInputChange}
              className="ui-input font-mono"
            >
              <option value={9600}>9600</option>
              <option value={14400}>14400</option>
              <option value={19200}>19200</option>
              <option value={38400}>38400</option>
              <option value={57600}>57600</option>
              <option value={115200}>115200</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>
              Nama Device
            </label>
            <input
              type="text"
              name="deviceName"
              value={config.deviceName}
              onChange={handleInputChange}
              className="ui-input"
              placeholder="Arduino Fingerprint"
            />
          </div>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="ui-btn-secondary flex-1"
            >
              {testing ? "Menguji..." : "Test Koneksi"}
            </button>

            <button
              type="submit"
              className="ui-btn-primary flex-1"
            >
              Simpan Konfigurasi
            </button>
          </div>
        </form>

        <section className="mt-8 border-t border-slate-100 pt-6">
          <h3 className="text-base font-bold text-slate-900">ID fingerprint tersimpan di ESP32</h3>
          <p className="mb-4 mt-1 text-sm text-slate-500">Daftar ini dibaca langsung dari memori sensor melalui Wi-Fi.</p>
          <button
            type="button"
            onClick={handleListFingerprints}
            disabled={testing}
            className="ui-btn w-full bg-slate-900 text-white hover:bg-slate-800"
          >
            {testing ? "Membaca..." : "Muat ID dari ESP32"}
          </button>
          <div className="mt-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 font-mono text-sm text-slate-700">
            {storedFingerprintIds.length > 0 ? storedFingerprintIds.join(", ") : <span className="font-sans text-slate-500">Belum ada daftar ID. Klik tombol untuk membaca sensor.</span>}
          </div>

          <h3 className="mt-7 text-base font-bold text-slate-900">Hapus ID fingerprint di ESP32</h3>
          <p className="mb-4 mt-1 text-sm text-slate-500">
            Masukkan ID fingerprint yang ingin dihapus dari memori sensor. ID harus berada pada rentang 1 sampai 127.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="number"
              min="1"
              max="127"
              value={fingerprintId}
              onChange={(e) => setFingerprintId(e.target.value)}
              placeholder="Contoh: 12"
              className="ui-input font-mono placeholder:font-sans focus:border-rose-400 focus:ring-rose-500/15 sm:flex-1"
            />
            <button
              type="button"
              onClick={handleDeleteFingerprint}
              disabled={deleting}
              className="ui-btn bg-rose-600 text-white hover:bg-rose-700"
            >
              {deleting ? "Menghapus..." : "Hapus ID"}
            </button>
          </div>
          <button
            type="button"
            onClick={handleDeleteAllFingerprints}
            disabled={deleting}
            className="ui-btn-danger mt-3 w-full"
          >
            Hapus Semua Fingerprint di ESP32
          </button>
        </section>

        {/* Help Section */}
        <div className="mt-8 border-t border-slate-100 pt-6">
          <h3 className="mb-3 text-base font-bold text-slate-900">Informasi Serial Port</h3>
          <ul className="space-y-2 text-sm text-slate-600">
            <li>
              <strong className="font-mono text-slate-800">COM7:</strong> Serial port di Windows (bisa berbeda tergantung device)
            </li>
            <li>
              <strong className="font-mono text-slate-800">/dev/ttyUSB0:</strong> Serial port di Linux
            </li>
            <li>
              <strong className="font-mono text-slate-800">/dev/cu.usbserial-*:</strong> Serial port di macOS
            </li>
            <li>
              <strong className="text-slate-800">Baud Rate 115200:</strong> Kecepatan komunikasi dengan Arduino (standard)
            </li>
          </ul>

          <h4 className="mb-2 mt-5 text-sm font-bold text-slate-900">Cara Menemukan Serial Port:</h4>
          <div className="space-y-2 rounded-2xl border border-sky-100 bg-sky-50/70 p-4 text-sm text-sky-900/80">
            <p><strong className="text-sky-900">Windows (Device Manager):</strong></p>
            <ul className="ml-4 list-disc space-y-1">
              <li>Buka Device Manager</li>
              <li>Cari &quot;COM &amp; LPT Ports&quot;</li>
              <li>Catat nomor port (contoh: COM7)</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
