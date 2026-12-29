"use client";

import { useEffect, useState } from "react";

interface ArduinoConfig {
  deviceId: string;
  ipAddress: string;
  port: number;
  isActive: boolean;
  status: string;
  lastChecked?: string;
}

export default function ArduinoSettings() {
  const [config, setConfig] = useState<ArduinoConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");

  // Form state
  const [deviceId, setDeviceId] = useState("");
  const [ipAddress, setIpAddress] = useState("");
  const [port, setPort] = useState(3000);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const response = await fetch("/api/arduino-config");
      const data = await response.json();
      setConfig(data);
      setDeviceId(data.deviceId);
      setIpAddress(data.ipAddress);
      setPort(data.port);
    } catch (error) {
      console.error("Error loading config:", error);
      setMessage("Gagal memuat konfigurasi");
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!ipAddress.trim()) {
      setMessage("IP Address harus diisi");
      setMessageType("error");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/arduino-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          deviceId: deviceId || "ESP32-01",
          ipAddress,
          port,
        }),
      });

      const data = await response.json();
      if (response.ok) {
        setConfig(data.config);
        setMessage(data.message);
        setMessageType("success");
      } else {
        setMessage(data.error || "Gagal menyimpan konfigurasi");
        setMessageType("error");
      }
    } catch (error) {
      console.error("Error saving config:", error);
      setMessage("Terjadi kesalahan");
      setMessageType("error");
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!ipAddress.trim()) {
      setMessage("IP Address harus diisi");
      setMessageType("error");
      return;
    }

    setTesting(true);
    try {
      const response = await fetch("/api/arduino-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "testConnection",
          ipAddress,
          port,
        }),
      });

      const data = await response.json();
      if (response.ok) {
        setMessage(`Status koneksi: ${data.status}`);
        setMessageType(data.status === "Connected" ? "success" : "error");
      } else {
        setMessage(data.error || "Gagal test koneksi");
        setMessageType("error");
      }
    } catch (error) {
      console.error("Error testing connection:", error);
      setMessage("Terjadi kesalahan saat test koneksi");
      setMessageType("error");
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-6 text-sm text-slate-500">
        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />
        Memuat konfigurasi Arduino...
      </div>
    );
  }

  const inputClass = "ui-input mt-1.5 text-sm";
  const labelClass = "block text-sm font-semibold text-slate-700";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="ui-eyebrow">Perangkat</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Konfigurasi Arduino</h2>
        <p className="mt-1 text-sm text-slate-500">
          Atur IP address dan port Arduino/ESP32 untuk integrasi sidik jari
        </p>
      </div>

      {/* Message Alert */}
      {message && (
        <div
          className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
            messageType === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {message}
        </div>
      )}

      {/* Status Card */}
      {config && (
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-5">
          <h3 className="mb-4 text-base font-bold text-slate-900">
            Status Koneksi
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200/70">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</p>
              <p className="mt-1.5">
                <span
                  className={`ui-badge text-sm ${
                    config.status === "Connected"
                      ? "bg-emerald-50 text-emerald-700"
                      : config.status === "Offline"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {config.status}
                </span>
              </p>
            </div>
            <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200/70">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Terakhir Dicheck</p>
              <p className="mt-1.5 font-mono text-sm text-slate-800">
                {config.lastChecked
                  ? new Date(config.lastChecked).toLocaleString("id-ID")
                  : "-"}
              </p>
            </div>
            <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200/70">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Perangkat ID</p>
              <p className="mt-1.5 font-mono text-sm text-slate-800">{config.deviceId}</p>
            </div>
            <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200/70">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Alamat</p>
              <p className="mt-1.5 font-mono text-sm text-slate-800">
                {config.ipAddress}:{config.port}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Configuration Form */}
      <div className="space-y-4 rounded-2xl border border-slate-200/80 p-5">
        <h3 className="text-base font-bold text-slate-900">
          Atur Konfigurasi
        </h3>

        <div>
          <label className={labelClass}>
            Device ID
          </label>
          <input
            type="text"
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            placeholder="Contoh: ESP32-01"
            className={inputClass}
          />
          <p className="mt-1 text-xs text-slate-500">
            Identitas unik untuk perangkat Arduino/ESP32
          </p>
        </div>

        <div>
          <label className={labelClass}>
            IP Address Arduino
          </label>
          <input
            type="text"
            value={ipAddress}
            onChange={(e) => setIpAddress(e.target.value)}
            placeholder="Contoh: 192.168.1.100"
            className={`${inputClass} font-mono placeholder:font-sans`}
          />
          <p className="mt-1 text-xs text-slate-500">
            Alamat IP lokal Arduino/ESP32 di jaringan Anda
          </p>
        </div>

        <div>
          <label className={labelClass}>
            Port
          </label>
          <input
            type="number"
            value={port}
            onChange={(e) => setPort(parseInt(e.target.value) || 3000)}
            placeholder="3000"
            className={`${inputClass} font-mono placeholder:font-sans`}
          />
          <p className="mt-1 text-xs text-slate-500">
            Port yang digunakan Arduino (default: 3000)
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <button
            onClick={handleTestConnection}
            disabled={testing || !ipAddress}
            className="ui-btn-secondary flex-1"
          >
            {testing ? "Testing..." : "Test Koneksi"}
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !ipAddress}
            className="ui-btn-primary flex-1"
          >
            {saving ? "Menyimpan..." : "Simpan Konfigurasi"}
          </button>
        </div>
      </div>

      {/* Help Section */}
      <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-5">
        <h3 className="mb-3 text-base font-bold text-sky-900">
          Cara Mencari IP Arduino
        </h3>
        <ol className="list-inside list-decimal space-y-2 text-sm leading-relaxed text-sky-900/80">
          <li>
            Buka Serial Monitor di Arduino IDE dengan baud rate <code className="rounded-md bg-white px-1.5 py-0.5 font-mono text-xs text-sky-800 ring-1 ring-sky-100">115200</code>
          </li>
          <li>
            Cari baris yang berisi <code className="rounded-md bg-white px-1.5 py-0.5 font-mono text-xs text-sky-800 ring-1 ring-sky-100">IP: 192.168.x.x</code> di output
          </li>
          <li>
            Salin IP tersebut dan masukkan ke field di atas
          </li>
          <li>
            Klik tombol &quot;Test Koneksi&quot; untuk memverifikasi
          </li>
        </ol>
      </div>
    </div>
  );
}
