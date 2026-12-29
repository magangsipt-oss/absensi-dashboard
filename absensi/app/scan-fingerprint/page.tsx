"use client";

import { useState } from "react";
import { FingerprintIcon } from "../_components/portal";

export default function FingerprintScanner() {
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<{
    id?: string;
    error?: string;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "">("");

  const handleScan = async () => {
    setScanning(true);
    setMessage("");
    setResult(null);

    try {
      const response = await fetch("/api/serial-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "scanFingerprint",
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Server error: ${response.status} - ${errorText}`);
      }

      const text = await response.text();
      if (!text) {
        throw new Error("Empty response from server");
      }

      const data = JSON.parse(text);

      if (data.success) {
        setMessageType("success");
        setMessage(`✅ Berhasil! Fingerprint ID: ${data.fingerprintId}`);
        setResult({ id: data.fingerprintId });
      } else {
        setMessageType("error");
        setMessage(`❌ ${data.error || "Scan gagal"}`);
        setResult({ error: data.error });
      }
    } catch (error) {
      setMessageType("error");
      const errorMsg =
        error instanceof Error ? error.message : "Scan gagal";
      setMessage(`❌ ${errorMsg}`);
      setResult({ error: errorMsg });
      console.error("Scan error:", error);
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10 text-slate-800">
      <div className="ui-card ui-rise w-full max-w-md p-6 text-center sm:p-8">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow">
          <FingerprintIcon className="h-8 w-8" />
        </span>
        <p className="ui-eyebrow mt-5">Perangkat</p>
        <h1 className="ui-title mt-1 mb-6">
          Fingerprint Scanner
        </h1>

        <button
          onClick={handleScan}
          disabled={scanning}
          className={`ui-btn w-full py-4 text-base ${
            scanning
              ? "bg-slate-200 text-slate-500"
              : "bg-gradient-to-b from-emerald-500 to-emerald-600 text-white shadow-glow hover:from-emerald-600 hover:to-emerald-700 active:scale-[0.98]"
          }`}
        >
          {scanning && <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" aria-hidden />}
          {scanning ? "Scanning..." : "Scan Fingerprint"}
        </button>

        {message && (
          <div
            className={`mt-6 rounded-2xl border p-4 text-center text-sm font-semibold ${
              messageType === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {message}
          </div>
        )}

        {result?.id && (
          <div className="mt-6 rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-teal-50/60 p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Fingerprint ID Terdeteksi:</p>
            <p className="mt-1 text-center font-mono text-4xl font-bold text-slate-900">
              {result.id}
            </p>
          </div>
        )}

        {/* Info */}
        <div className="mt-8 border-t border-slate-100 pt-6">
          <p className="text-center text-sm text-slate-500">
            Pastikan Arduino sudah terhubung ke <span className="font-mono font-semibold text-slate-700">COM7</span> sebelum scan
          </p>
        </div>
      </div>
    </div>
  );
}
