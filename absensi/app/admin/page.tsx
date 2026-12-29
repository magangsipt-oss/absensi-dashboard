"use client";

import { useEffect, useState } from "react";
import { ArrowIcon, ClockIcon, DocumentIcon, FingerprintIcon, RequestIcon, ShieldIcon } from "../_components/portal";

interface AttendanceRecord {
  id: number;
  name: string;
  time: string;
  status: string;
  note: string;
  checkedAt: string;
}

interface Employee {
  id: number;
  name: string;
  nim?: string | null;
  email: string;
  department: string;
  hasPin?: boolean;
  createdAt: string;
}

interface FingerprintMapping {
  id: number;
  deviceId?: string | null;
  templateId: number;
  employeeId?: number | null;
  createdAt: string;
}

interface FingerprintVerificationLog {
  id: number;
  employeeId?: number | null;
  deviceId?: string | null;
  templateId: number;
  status: string;
  note?: string | null;
  verifiedAt: string;
}

interface AnnualAttendanceDay {
  date: string;
  totalScans: number;
  hadir: number;
  terlambat: number;
  pulang: number;
  izin: number;
  sakit: number;
  alpha: number;
  attendees: Array<{ name: string; status: string }>;
  absentEmployees: string[];
}

interface AttendanceState {
  today: string;
  records: AttendanceRecord[];
  employees: Employee[];
  mappings?: FingerprintMapping[];
  verificationLogs?: FingerprintVerificationLog[];
  annualSummary?: {
    year: number;
    workdays: AnnualAttendanceDay[];
  };
}

export default function AdminPage() {
  const [attendance, setAttendance] = useState<AttendanceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>("Semua");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [dataLoadError, setDataLoadError] = useState<string | null>(null);
  const [fingerprintListener, setFingerprintListener] = useState("Menyiapkan listener fingerprint...");
  const [mappingMessage, setMappingMessage] = useState<string | null>(null);
  const [manualMessage, setManualMessage] = useState<string | null>(null);
  const [archives, setArchives] = useState<Array<{ month: string; rows: number }>>([]);
  const [manualForm, setManualForm] = useState({
    employeeId: "",
    status: "sakit",
    date: "",
    time: "08:00",
    note: "",
  });
  const [selectedEmployees, setSelectedEmployees] = useState<Record<number, string>>({});
  const [pinEditId, setPinEditId] = useState<number | null>(null);
  const [pinValue, setPinValue] = useState("");
  const [pinMessage, setPinMessage] = useState<{ text: string; ok: boolean } | null>(null);

  const savePin = async (employee: Employee) => {
    if (!/^\d{6}$/.test(pinValue)) {
      setPinMessage({ text: "PIN harus 6 angka.", ok: false });
      return;
    }
    const response = await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setPin", employeeId: employee.id, pin: pinValue }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => ({}))) as { error?: string } | undefined;
    if (!response?.ok) {
      setPinMessage({ text: data?.error ?? "Gagal menyimpan PIN.", ok: false });
      return;
    }
    setPinMessage({ text: `PIN ${employee.name} tersimpan. Berikan PIN ini langsung ke pegawai.`, ok: true });
    setPinEditId(null);
    setPinValue("");
    void fetchAttendance();
  };

  const fetchAttendance = async () => {
    try {
      const response = await fetch("/api/attendance");
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal memuat data absensi");
      }
      if (
        !Array.isArray(data.records) ||
        !Array.isArray(data.employees) ||
        !Array.isArray(data.mappings)
      ) {
        throw new Error("Respons server tidak berisi data absensi yang valid.");
      }
      setAttendance(data);
      setDataLoadError(null);
    } catch (err) {
      console.error(err);
      setDataLoadError("Data absensi gagal dimuat. Data yang tidak tampil belum tentu terhapus. Periksa koneksi database, lalu coba muat ulang.");
    } finally {
      setLoading(false);
    }
  };

  const downloadCSV = (rows: string[][], filename: string) => {
    const csvContent = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExport = () => {
    if (!attendance) return;
    const rows = [["No", "Nama", "Jam", "Status", "Catatan", "Waktu"]];
    attendance.records.forEach((record, idx) => {
      rows.push([String(idx + 1), record.name, record.time, record.status, record.note, record.checkedAt]);
    });
    downloadCSV(rows, "absensi.csv");
  };

  const handleDeleteRecord = async (recordId: number) => {
    if (!window.confirm("Hapus satu catatan absensi ini secara permanen?")) return;
    setBusy(true);
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deleteRecord",
          recordId,
          confirmation: "DELETE_SINGLE_ATTENDANCE_RECORD",
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Gagal menghapus record");
      }
      setAttendance(data);
    } catch (err) {
      console.error(err);
      setMsg(err instanceof Error ? err.message : "Gagal menghapus record");
      setTimeout(() => setMsg(null), 4000);
    } finally {
      setBusy(false);
    }
  };

  const submitManualAttendance = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!manualForm.employeeId) {
      setManualMessage("Pilih pegawai terlebih dahulu.");
      return;
    }
    setBusy(true);
    setManualMessage(null);
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "addDaily",
          employeeId: Number(manualForm.employeeId),
          status: manualForm.status,
          tgl: manualForm.date || attendance?.today,
          masuk: manualForm.status === "site" ? manualForm.time || "08:00" : "-",
          keterangan: manualForm.note,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyimpan absensi manual");
      await fetchAttendance();
      setManualForm((current) => ({ ...current, employeeId: "", note: "" }));
      setManualMessage("Absensi manual berhasil disimpan.");
    } catch (error) {
      setManualMessage(error instanceof Error ? error.message : "Gagal menyimpan absensi manual");
    } finally {
      setBusy(false);
    }
  };

  const syncSensorTemplates = async () => {
    setBusy(true);
    setMappingMessage(null);
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncSensorTemplates" }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menyinkronkan template ESP32");
      await fetchAttendance();
      setMappingMessage(
        result.queued
          ? "Permintaan sinkronisasi dikirim. ESP32 akan mengirim ID yang tersimpan saat online; daftar diperbarui otomatis."
          : `${result.syncedCount} template dari ESP32 berhasil disinkronkan. Pilih pegawai untuk mengisi mapping.`
      );
    } catch (error) {
      setMappingMessage(error instanceof Error ? error.message : "Gagal menyinkronkan template ESP32");
    } finally {
      setBusy(false);
    }
  };

  const updateTemplateMapping = async (templateId: number, employeeId: number | null) => {
    setBusy(true);
    setMappingMessage(null);
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mapTemplate", templateId, employeeId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal memperbarui mapping");
      await fetchAttendance();
      setSelectedEmployees((current) => ({ ...current, [templateId]: "" }));
    } catch (error) {
      setMappingMessage(error instanceof Error ? error.message : "Gagal memperbarui mapping");
    } finally {
      setBusy(false);
    }
  };

  const deleteTemplateMapping = async (templateId: number) => {
    if (
      !window.confirm(
        `Hapus ID ${templateId}? Sidik jari ID ini akan dihapus dari sensor ESP32 dan tidak bisa dikembalikan. Pegawai harus daftar ulang.`
      )
    ) {
      return;
    }
    setBusy(true);
    setMappingMessage(null);
    try {
      const response = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "deleteMapping",
          templateId,
          confirmation: "DELETE_FINGERPRINT_MAPPING",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gagal menghapus mapping");
      await fetchAttendance();
      setMappingMessage(
        `ID ${templateId} dihapus dari web. Perintah hapus dikirim ke ESP32 dan dijalankan saat perangkat online.`
      );
    } catch (error) {
      setMappingMessage(error instanceof Error ? error.message : "Gagal menghapus mapping");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchAttendance();
      void fetch("/api/attendance/archive")
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.archives)) setArchives(data.archives);
        })
        .catch(() => undefined);
    }, 0);

    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const listenForFingerprint = async () => {
      try {
        const modeResponse = await fetch("/api/serial-config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "setScanMode", enabled: true }),
        });
        if (!modeResponse.ok) throw new Error("Gagal mengaktifkan listener serial");
        if (!cancelled) setFingerprintListener("Listener fingerprint aktif");

        while (!cancelled) {
          const response = await fetch("/api/serial-config", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "scanFingerprint" }),
          });
          const result = await response.json().catch(() => ({}));

          if (response.ok && result.saved) {
            await fetchAttendance();
            if (!cancelled) {
              setFingerprintListener(result.skipped ? "Scan duplikat, tidak dicatat ulang" : `Berhasil absen: ${result.employeeName || `ID ${result.fingerprintId}`}`);
            }
          } else if (response.ok && result.fingerprintId && !cancelled) {
            setFingerprintListener(`Fingerprint terbaca: ID ${result.fingerprintId}, belum tersimpan`);
          }
        }
      } catch {
        if (!cancelled) {
          setFingerprintListener("Listener gagal, mencoba lagi dalam 3 detik...");
          window.setTimeout(() => {
            if (!cancelled) listenForFingerprint();
          }, 3000);
        }
      }
    };

    listenForFingerprint();
    return () => {
      cancelled = true;
    };
  }, []);

  // server info for ESP32 connection
  interface ServerInfo {
    ip: string | null;
    port: string | null;
    publicUrl: string | null;
  }

  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);

  const [devices, setDevices] = useState<Record<string, string>>({});
  const [deviceIdInput, setDeviceIdInput] = useState("");
  const [deviceIpInput, setDeviceIpInput] = useState("");

  const fetchDevices = async () => {
    try {
      const res = await fetch("/api/devices");
      if (!res.ok) return;
      const json = await res.json();
      setDevices(json.devices || {});
    } catch {
      // ignore device-list load failures in admin background state
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchDevices();
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const addDevice = async () => {
    if (!deviceIdInput || !deviceIpInput) return alert("Isi deviceId dan IP");
    setBusy(true);
    try {
      const res = await fetch("/api/devices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ deviceId: deviceIdInput, ip: deviceIpInput }) });
      const json = await res.json();
      if (res.ok) setDevices(json.devices || {});
      setDeviceIdInput("");
      setDeviceIpInput("");
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const fetchInfo = async () => {
      try {
        const res = await fetch("/api/server-info");
        if (!res.ok) return;
        const json = await res.json();
        setServerInfo(json);
      } catch {
        // ignore
      }
    };
    const id = window.setTimeout(() => {
      void fetchInfo();
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // helpers: base64url <-> ArrayBuffer
  const bufferToBase64Url = (buffer: ArrayBuffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    const b64 = btoa(binary);
    return b64.replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  };

  const base64UrlToBuffer = (base64urlStr: string) => {
    const padding = "=".repeat((4 - (base64urlStr.length % 4)) % 4);
    const base64 = base64urlStr.replace(/-/g, "+").replace(/_/g, "/") + padding;
    const raw = atob(base64);
    const buffer = new ArrayBuffer(raw.length);
    const uint = new Uint8Array(buffer);
    for (let i = 0; i < raw.length; ++i) uint[i] = raw.charCodeAt(i);
    return buffer;
  };

  const bufferToBase64 = (buffer: ArrayBuffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  };

  const base64ToBuffer = (b64: string) => {
    const raw = atob(b64);
    const buffer = new ArrayBuffer(raw.length);
    const uint = new Uint8Array(buffer);
    for (let i = 0; i < raw.length; ++i) uint[i] = raw.charCodeAt(i);
    return buffer;
  };

  // Register biometric (WebAuthn) for an employee
  const registerBiometric = async (employeeId: number) => {
    try {
      setMsg("Memulai pendaftaran biometric...");
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "webauthnRegisterOptions", employeeId }),
      });
      const options = await res.json();
      if (!res.ok) {
        setMsg("Gagal mendapatkan options: " + (options.error || res.statusText));
        return;
      }

      // convert challenges and ids to ArrayBuffers
      options.challenge = base64UrlToBuffer(options.challenge);
      if (options.user && options.user.id) options.user.id = base64UrlToBuffer(options.user.id);
      if (options.excludeCredentials)
        options.excludeCredentials = options.excludeCredentials.map((c: any) => ({ ...c, id: base64UrlToBuffer(c.id) }));

      const credential: any = await (navigator as any).credentials.create({ publicKey: options });
      if (!credential) throw new Error("No credential returned");

      const attestation = {
        id: credential.id,
        rawId: bufferToBase64Url(credential.rawId),
        response: {
          clientDataJSON: bufferToBase64Url(credential.response.clientDataJSON),
          attestationObject: bufferToBase64Url(credential.response.attestationObject),
        },
        type: credential.type,
      };

      const verifyRes = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "webauthnRegisterVerify", employeeId, attestation }),
      });
      const verifyJson = await verifyRes.json();
      if (verifyRes.ok) {
        setMsg("Pendaftaran biometric berhasil.");
        await fetchAttendance();
      } else {
        setMsg("Pendaftaran gagal: " + (verifyJson.error || "unknown"));
      }
    } catch (err: any) {
      console.error(err);
      setMsg("Error pendaftaran: " + (err.message || err));
    } finally {
      setTimeout(() => setMsg(null), 4000);
    }
  };

  // Authenticate (check-in) using biometric
  const checkInWithBiometric = async (employeeId: number) => {
    try {
      setMsg("Memulai autentikasi biometric...");
      const res = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "webauthnAuthOptions", employeeId }),
      });
      const options = await res.json();
      if (!res.ok) {
        setMsg("Gagal membuat options: " + (options.error || res.statusText));
        return;
      }

      options.challenge = base64UrlToBuffer(options.challenge);
      if (options.allowCredentials)
        options.allowCredentials = options.allowCredentials.map((c: any) => ({ ...c, id: base64UrlToBuffer(c.id) }));

      const assertion: any = await (navigator as any).credentials.get({ publicKey: options });
      if (!assertion) throw new Error("No assertion returned");

      const clientAssertion = {
        id: assertion.id,
        rawId: bufferToBase64Url(assertion.rawId),
        response: {
          authenticatorData: bufferToBase64Url(assertion.response.authenticatorData),
          clientDataJSON: bufferToBase64Url(assertion.response.clientDataJSON),
          signature: bufferToBase64Url(assertion.response.signature),
          userHandle: assertion.response.userHandle ? bufferToBase64Url(assertion.response.userHandle) : null,
        },
        type: assertion.type,
      };

      const verifyRes = await fetch("/api/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "webauthnAuthVerify", employeeId, assertion: clientAssertion }),
      });
      const verifyJson = await verifyRes.json();
      if (verifyRes.ok) {
        setMsg("Check-in berhasil lewat fingerprint.");
        await fetchAttendance();
      } else {
        setMsg("Autentikasi gagal: " + (verifyJson.error || "unknown"));
      }
    } catch (err: any) {
      console.error(err);
      setMsg("Error autentikasi: " + (err.message || err));
    } finally {
      setTimeout(() => setMsg(null), 4000);
    }
  };

  const safeAttendance: AttendanceState = attendance ?? {
    today: new Date().toISOString().split("T")[0],
    records: [],
    employees: [],
    mappings: [],
    verificationLogs: [],
    annualSummary: { year: new Date().getFullYear(), workdays: [] },
  };

  const todaySummary = safeAttendance.annualSummary?.workdays.find((day) => day.date === safeAttendance.today);
  const stats = {
    Hadir: safeAttendance.records.filter((r) => r.status === "Hadir").length,
    Terlambat: safeAttendance.records.filter((r) => r.status === "Terlambat").length,
    Izin: safeAttendance.records.filter((r) => r.status === "Izin").length,
    Alpha: safeAttendance.records.filter((r) => r.status === "Alpha").length,
  };

  const filteredRecords =
    filterStatus === "Semua"
      ? safeAttendance.records
      : safeAttendance.records.filter((r) => r.status === filterStatus);

  const latestFingerprint = [...(safeAttendance.mappings ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )[0];

  const latestFingerprintEmployee = latestFingerprint?.employeeId
    ? safeAttendance.employees.find((employee) => employee.id === latestFingerprint.employeeId)
    : null;

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      fetchAttendance();
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, []);

  const sectionTitle = "mt-1 text-xl font-bold tracking-tight text-slate-900";
  const sectionNote = "mt-1 text-sm leading-relaxed text-slate-500";
  const fieldLabel = "flex flex-col gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500";
  const listenerTone = fingerprintListener.startsWith("Listener gagal")
    ? "bg-rose-500"
    : fingerprintListener.startsWith("Menyiapkan")
      ? "bg-amber-400"
      : "bg-emerald-500";

  return (
    <div className="min-h-screen px-4 py-8 text-slate-800 sm:px-6 sm:py-10">
      <main className="mx-auto max-w-6xl space-y-6">
        {msg && (
          <div className="ui-rise rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 shadow-soft" role="status">
            {msg}
          </div>
        )}
        {dataLoadError && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-soft" role="alert">
            <span>{dataLoadError}</span>
            <button onClick={() => void fetchAttendance()} className="font-semibold underline underline-offset-2">
              Coba lagi
            </button>
          </div>
        )}

        {!attendance ? (
          <section className="ui-card ui-rise p-6 sm:p-8" role="status">
            <p className="ui-eyebrow">SIPTARA · Panel admin</p>
            <h1 className="ui-title mt-2">Admin Dashboard</h1>
            <p className="ui-subtitle flex items-center gap-2">
              {loading && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden />}
              {loading ? "Memuat data absensi..." : "Data belum tersedia. Ringkasan kosong tidak ditampilkan agar tidak disalahartikan sebagai data terhapus."}
            </p>
            {!loading && (
              <button onClick={() => void fetchAttendance()} className="ui-btn-primary mt-5">
                Coba muat ulang
              </button>
            )}
          </section>
        ) : (
          <>
        {/* Kepala halaman */}
        <section className="ui-card ui-rise relative overflow-hidden p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-gradient-to-br from-emerald-200/50 to-teal-100/20 blur-2xl" aria-hidden />
          <div className="relative flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <span className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-glow sm:flex">
                <ShieldIcon className="h-7 w-7" />
              </span>
              <div>
                <p className="ui-eyebrow">SIPTARA · Panel admin</p>
                <h1 className="ui-title mt-1">Admin Dashboard</h1>
                <p className="ui-subtitle mt-1!">Kelola dan pantau seluruh data absensi</p>
              </div>
            </div>
            <a href="/" className="ui-btn-secondary">
              ← Kembali
            </a>
          </div>
          <nav className="relative mt-6 grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-1.5 sm:inline-flex" aria-label="Rekap">
            <a href={`/daily-summary?date=${safeAttendance.today}`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-2 py-2 text-center text-xs leading-tight sm:px-4 sm:text-sm font-semibold text-emerald-700 shadow-sm ring-1 ring-slate-200/80 transition hover:text-emerald-800">
              <ClockIcon className="hidden h-4 w-4 sm:block" />
              Rekap harian
            </a>
            <a href="/monthly-summary" className="inline-flex items-center justify-center gap-2 rounded-xl px-2 py-2 text-center text-xs leading-tight sm:px-4 sm:text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-sm">
              <DocumentIcon className="hidden h-4 w-4 sm:block" />
              Rekap bulanan
            </a>
            <a href="/employee-monthly" className="inline-flex items-center justify-center gap-2 rounded-xl px-2 py-2 text-center text-xs leading-tight sm:px-4 sm:text-sm font-semibold text-slate-600 transition hover:bg-white hover:text-slate-900 hover:shadow-sm">
              <UserIcon className="hidden h-4 w-4 sm:block" />
              Absen per pegawai
            </a>
          </nav>
        </section>

        {/* Statistik */}
        <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {[
            { label: "Hadir", value: stats.Hadir, tile: "bg-emerald-50 text-emerald-600 ring-emerald-100", icon: <RequestIcon className="h-5 w-5" /> },
            { label: "Terlambat", value: stats.Terlambat, tile: "bg-amber-50 text-amber-600 ring-amber-100", icon: <ClockIcon className="h-5 w-5" /> },
            { label: "Izin", value: stats.Izin, tile: "bg-blue-50 text-blue-600 ring-blue-100", icon: <DocumentIcon className="h-5 w-5" /> },
            { label: "Alpha", value: stats.Alpha, tile: "bg-rose-50 text-rose-600 ring-rose-100", icon: <CrossIcon className="h-5 w-5" /> },
          ].map((item, index) => (
            <div
              key={item.label}
              className="ui-card ui-rise p-4 transition hover:-translate-y-0.5 hover:shadow-lift sm:p-5"
              style={{ animationDelay: `${60 + index * 50}ms` }}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-500">{item.label}</p>
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${item.tile}`}>{item.icon}</span>
              </div>
              <p className="mt-3 font-mono text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{item.value}</p>
              <p className="mt-1 text-xs text-slate-400">total catatan</p>
            </div>
          ))}
        </section>

        {/* Status listener fingerprint */}
        <section className="ui-card ui-rise flex items-start gap-4 p-5 sm:items-center" style={{ animationDelay: "120ms" }}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-lg shadow-blue-500/20">
            <FingerprintIcon className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="ui-eyebrow text-blue-600!">Status penerimaan fingerprint</p>
            <p className="mt-1 flex items-start gap-2 font-semibold text-slate-900">
              <span className="relative mt-[7px] flex h-2.5 w-2.5 shrink-0">
                <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${listenerTone}`} />
                <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${listenerTone}`} />
              </span>
              <span className="min-w-0">{fingerprintListener}</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">Tempelkan jari pada sensor. Admin akan memperbarui data absensi otomatis.</p>
          </div>
        </section>

        {/* Rekap harian */}
        <section className="ui-card ui-rise p-6 sm:p-7" style={{ animationDelay: "160ms" }}>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="ui-eyebrow">Rekap harian</p>
              <h2 className={sectionTitle}>Ringkasan kehadiran hari ini</h2>
              <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm text-slate-500">
                <ClockIcon className="h-4 w-4" />
                {safeAttendance.today}
              </p>
            </div>
            <a href={`/daily-summary?date=${safeAttendance.today}`} className="ui-btn-secondary">
              Lihat detail harian
              <ArrowIcon className="h-4 w-4" />
            </a>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {[
              ["Hadir", todaySummary?.hadir ?? stats.Hadir, "border-emerald-100 bg-emerald-50/60 text-emerald-700"],
              ["Terlambat", todaySummary?.terlambat ?? stats.Terlambat, "border-amber-100 bg-amber-50/60 text-amber-700"],
              ["Pulang", todaySummary?.pulang ?? 0, "border-sky-100 bg-sky-50/60 text-sky-700"],
              ["Izin / Sakit", (todaySummary?.izin ?? 0) + (todaySummary?.sakit ?? 0), "border-blue-100 bg-blue-50/60 text-blue-700"],
              ["Alpha", todaySummary?.alpha ?? 0, "border-rose-100 bg-rose-50/60 text-rose-700"],
            ].map(([label, value, tone]) => (
              <div key={String(label)} className={`rounded-2xl border p-4 ${tone}`}>
                <p className="text-xs font-semibold uppercase tracking-wide opacity-80">{label}</p>
                <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                Pegawai hadir
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {todaySummary?.attendees.length
                  ? todaySummary.attendees.map((person) => `${person.name} (${person.status})`).join(", ")
                  : "Belum ada pegawai hadir"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden />
                Pegawai alpha
              </p>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {todaySummary?.absentEmployees.length
                  ? todaySummary.absentEmployees.join(", ")
                  : "Tidak ada data alpha"}
              </p>
            </div>
          </div>
        </section>

        {/* Input manual */}
        <section className="ui-card p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100 sm:flex">
              <RequestIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="ui-eyebrow">Input manual</p>
              <h2 className={sectionTitle}>Tambah absensi (Sakit, Izin, Site, Alpha)</h2>
            </div>
          </div>
          <form onSubmit={submitManualAttendance} className="mt-5 grid gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 md:grid-cols-2 lg:grid-cols-5">
            <label className={fieldLabel}>
              Pegawai
              <select
                value={manualForm.employeeId}
                onChange={(e) => setManualForm({ ...manualForm, employeeId: e.target.value })}
                className="ui-input text-sm normal-case tracking-normal"
              >
                <option value="">Pilih pegawai</option>
                {safeAttendance.employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>{employee.name}</option>
                ))}
              </select>
            </label>
            <label className={fieldLabel}>
              Status
              <select
                value={manualForm.status}
                onChange={(e) => setManualForm({ ...manualForm, status: e.target.value })}
                className="ui-input text-sm normal-case tracking-normal"
              >
                <option value="sakit">Sakit</option>
                <option value="izin">Izin</option>
                <option value="site">Site</option>
                <option value="alpha">Alpha</option>
              </select>
            </label>
            <label className={fieldLabel}>
              Tanggal
              <input
                type="date"
                required
                value={manualForm.date || safeAttendance.today}
                onChange={(e) => setManualForm({ ...manualForm, date: e.target.value })}
                className="ui-input font-mono text-sm normal-case tracking-normal"
              />
            </label>
            {manualForm.status === "site" ? (
              <label className={fieldLabel}>
                Jam masuk
                <input
                  type="time"
                  value={manualForm.time}
                  onChange={(e) => setManualForm({ ...manualForm, time: e.target.value })}
                  className="ui-input font-mono text-sm normal-case tracking-normal"
                />
              </label>
            ) : (
              <label className={fieldLabel}>
                Keterangan
                <input
                  type="text"
                  maxLength={200}
                  placeholder="Contoh: demam, urusan keluarga"
                  value={manualForm.note}
                  onChange={(e) => setManualForm({ ...manualForm, note: e.target.value })}
                  className="ui-input text-sm normal-case tracking-normal"
                />
              </label>
            )}
            <div className="flex items-end">
              <button type="submit" disabled={busy} className="ui-btn-primary w-full">
                Simpan
              </button>
            </div>
          </form>
          {manualMessage && (
            <p className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600" role="status">
              {manualMessage}
            </p>
          )}
        </section>

        {/* Semua data absensi */}
        <section className="ui-card overflow-hidden">
          <div className="flex flex-col items-start justify-between gap-4 p-6 pb-4 sm:flex-row sm:items-end sm:p-7 sm:pb-5">
            <div>
              <p className="ui-eyebrow">Rekaman terbaru</p>
              <h2 className={sectionTitle}>Semua data absensi</h2>
              <p className={sectionNote}>
                <span className="font-mono font-semibold text-slate-700">{filteredRecords.length}</span> catatan ditampilkan
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="ui-input py-2 text-sm font-semibold sm:w-40"
                aria-label="Filter status"
              >
                <option>Semua</option>
                <option>Hadir</option>
                <option>Terlambat</option>
                <option>Izin</option>
                <option>Alpha</option>
              </select>
              <button onClick={handleExport} className="ui-btn-primary py-2">
                <DocumentIcon className="h-4 w-4" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="max-h-[640px] overflow-auto border-t border-slate-100">
            <table className="ui-table min-w-[760px] [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-slate-50 [&_thead_th]:shadow-[inset_0_-1px_0_rgb(226_232_240)]">
              <thead>
                <tr>
                  <th className="w-14">No</th>
                  <th>Nama</th>
                  <th>Jam</th>
                  <th>Status</th>
                  <th>Catatan</th>
                  <th>Waktu</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.length > 0 ? (
                  filteredRecords.map((record, idx) => (
                    <tr key={record.id}>
                      <td className="font-mono text-xs text-slate-400!">{idx + 1}</td>
                      <td className="font-semibold text-slate-900!">{record.name}</td>
                      <td className="font-mono text-slate-700!">{record.time}</td>
                      <td>
                        <span
                          className={`ui-badge ring-1 ring-inset ${
                            record.status === "Hadir"
                              ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                              : record.status === "Terlambat"
                                ? "bg-amber-50 text-amber-700 ring-amber-200"
                                : record.status === "Izin"
                                  ? "bg-blue-50 text-blue-700 ring-blue-200"
                                  : record.status === "Pulang"
                                    ? "bg-sky-50 text-sky-700 ring-sky-200"
                                    : "bg-rose-50 text-rose-700 ring-rose-200"
                          }`}
                        >
                          {record.status}
                        </span>
                      </td>
                      <td className="text-slate-500!">{record.note}</td>
                      <td className="whitespace-nowrap font-mono text-xs text-slate-500!">
                        {new Date(record.checkedAt).toLocaleString("id-ID")}
                      </td>
                      <td className="text-right">
                        <button
                          onClick={() => handleDeleteRecord(record.id)}
                          disabled={busy}
                          className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                        >
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500!">
                      Tidak ada data absensi
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Arsip */}
        <section className="ui-card p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 ring-1 ring-slate-200 sm:flex">
              <DocumentIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="ui-eyebrow">Retensi data</p>
              <h2 className={sectionTitle}>Arsip absensi</h2>
              <p className={sectionNote}>
                Absensi lebih dari 2 bulan (bulan ini dan bulan lalu tetap tampil) diarsipkan otomatis tiap tanggal 1, lalu dihapus dari tabel utama.
              </p>
            </div>
          </div>
          {archives.length > 0 ? (
            <ul className="mt-5 flex flex-wrap gap-2">
              {archives.map((archive) => (
                <li key={archive.month}>
                  <a
                    href={`/api/attendance/archive?month=${archive.month}`}
                    className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    <DocumentIcon className="h-4 w-4" />
                    <span className="font-mono">{archive.month}</span> ({archive.rows} data) - Unduh CSV
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-5 rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">Belum ada arsip.</p>
          )}
        </section>

        {/* Pegawai */}
        <section className="ui-card overflow-hidden">
          <div className="flex items-start gap-4 p-6 pb-4 sm:p-7 sm:pb-5">
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100 sm:flex">
              <UserIcon className="h-5 w-5" />
            </span>
            <div>
              <p className="ui-eyebrow">Manajemen pegawai</p>
              <h2 className={sectionTitle}>Daftar pegawai aktif</h2>
              <p className={sectionNote}>Atur PIN 6 angka agar pegawai bisa masuk dan melihat status absennya di beranda.</p>
            </div>
          </div>
          {pinMessage && (
            <div className={`mx-6 mb-4 rounded-xl border px-4 py-3 text-sm font-medium sm:mx-7 ${pinMessage.ok ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-rose-200 bg-rose-50 text-rose-700"}`}>
              {pinMessage.text}
            </div>
          )}

          <div className="overflow-x-auto border-t border-slate-100">
            <table className="ui-table min-w-[720px]">
              <thead>
                <tr>
                  <th className="w-14">No</th>
                  <th>Nama</th>
                  <th>Email</th>
                  <th>Departemen</th>
                  <th>Bergabung</th>
                  <th>PIN</th>
                </tr>
              </thead>
              <tbody>
                {safeAttendance.employees && safeAttendance.employees.length > 0 ? (
                  safeAttendance.employees.map((employee, idx) => (
                    <tr key={employee.id}>
                      <td className="font-mono text-xs text-slate-400!">{idx + 1}</td>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-100 to-teal-100 text-xs font-bold text-emerald-700">
                            {employee.name.charAt(0).toUpperCase()}
                          </span>
                          <span className="leading-tight">
                            <span className="block whitespace-nowrap font-semibold text-slate-900">{employee.name}</span>
                            <span className="block font-mono text-xs text-slate-500">{employee.nim ? `NIM ${employee.nim}` : "NIM belum diisi"}</span>
                          </span>
                        </div>
                      </td>
                      <td className="text-slate-500!">{employee.email}</td>
                      <td>
                        <span className="ui-badge bg-slate-100 text-slate-600">{employee.department}</span>
                      </td>
                      <td className="whitespace-nowrap font-mono text-xs text-slate-500!">
                        {new Date(employee.createdAt).toLocaleDateString("id-ID")}
                      </td>
                      <td>
                        {pinEditId === employee.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="password"
                              inputMode="numeric"
                              autoComplete="new-password"
                              maxLength={6}
                              value={pinValue}
                              onChange={(event) => setPinValue(event.target.value.replace(/\D/g, ""))}
                              placeholder="6 angka"
                              className="ui-input w-28 px-2.5 py-1.5 font-mono text-sm"
                              aria-label={`PIN baru untuk ${employee.name}`}
                            />
                            <button type="button" onClick={() => void savePin(employee)} className="ui-btn-primary px-3 py-1.5 text-xs">
                              Simpan
                            </button>
                            <button type="button" onClick={() => { setPinEditId(null); setPinValue(""); }} className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline">
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className={`ui-badge ${employee.hasPin ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                              {employee.hasPin ? "Sudah" : "Belum"}
                            </span>
                            <button type="button" onClick={() => { setPinEditId(employee.id); setPinValue(""); setPinMessage(null); }} className="rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50">
                              {employee.hasPin ? "Ganti" : "Atur PIN"}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500!">
                      Tidak ada pegawai terdaftar
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Mapping fingerprint */}
        <section className="ui-card overflow-hidden">
          <div className="p-6 pb-4 sm:p-7 sm:pb-5">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-4">
                <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 sm:flex">
                  <FingerprintIcon className="h-5 w-5" />
                </span>
                <div>
                  <p className="ui-eyebrow">Fingerprint mappings</p>
                  <h2 className={sectionTitle}>Mapping template fingerprint ke pegawai</h2>
                </div>
              </div>
              <button
                onClick={syncSensorTemplates}
                disabled={busy}
                className="ui-btn bg-gradient-to-b from-blue-500 to-blue-600 text-white shadow-lg shadow-blue-500/25 hover:from-blue-600 hover:to-blue-700"
              >
                {busy ? "Memproses..." : "Sinkronkan dari ESP32"}
              </button>
            </div>
            {mappingMessage && (
              <p className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800" role="status">
                {mappingMessage}
              </p>
            )}
            <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-600">
              Sidik jari yang sudah tersimpan di sensor belum otomatis terhubung ke pegawai. Setelah
              sinkronisasi ESP32, ID yang sudah ditandai sebagai fingerprint tertunda pada pegawai
              akan dicocokkan otomatis. Untuk ID lain, pilih pegawai yang benar pada baris “Belum
              di-map”, lalu tekan “Map” sebelum pegawai mencoba absen.
            </p>
          </div>

          <div className="overflow-x-auto border-t border-slate-100">
            <table className="ui-table min-w-[680px]">
              <thead>
                <tr>
                  <th>Template ID</th>
                  <th>Device ID</th>
                  <th>Pegawai</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {!attendance ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-amber-800!">
                      Mapping tidak dapat ditampilkan karena data gagal dimuat. Baris kosong ini bukan bukti mapping terhapus.
                    </td>
                  </tr>
                ) : safeAttendance.mappings && safeAttendance.mappings.length > 0 ? (
                  safeAttendance.mappings.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-slate-100 px-2 font-mono text-sm font-bold text-slate-800">
                          {m.templateId}
                        </span>
                      </td>
                      <td className="font-mono text-xs text-slate-500!">{m.deviceId || "-"}</td>
                      <td>
                        {m.employeeId
                          ? <span className="font-semibold text-slate-900">{safeAttendance.employees.find((e) => e.id === m.employeeId)?.name || "-"}</span>
                          : (
                            <select
                              value={selectedEmployees[m.templateId] || ""}
                              onChange={(e) => setSelectedEmployees((current) => ({ ...current, [m.templateId]: e.target.value }))}
                              className="ui-input w-auto min-w-52 px-2.5 py-1.5 text-sm"
                            >
                              <option value="">-- pilih pegawai --</option>
                              {safeAttendance.employees.map((emp) => (
                                <option key={emp.id} value={emp.id}>{emp.name} ({emp.department})</option>
                              ))}
                            </select>
                          )}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`ui-badge ring-1 ring-inset ${m.employeeId ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-700 ring-amber-200"}`}>
                            {m.employeeId ? "Sudah terhubung" : "Belum di-map"}
                          </span>
                          {m.employeeId ? (
                            <button
                              onClick={() => updateTemplateMapping(m.templateId, null)}
                              disabled={busy}
                              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                            >
                              Unmap
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                const employeeId = Number(selectedEmployees[m.templateId]);
                                if (!employeeId) {
                                  setMappingMessage("Pilih pegawai terlebih dahulu.");
                                  return;
                                }
                                void updateTemplateMapping(m.templateId, employeeId);
                              }}
                              disabled={busy}
                              className="ui-btn-primary px-3 py-1 text-xs"
                            >
                              Map
                            </button>
                          )}
                          <button
                            onClick={() => void deleteTemplateMapping(m.templateId)}
                            disabled={busy}
                            className="ui-btn-danger px-3 py-1 text-xs"
                          >
                            Hapus ID
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500!">
                      Belum ada template tersinkron. Klik “Sinkronkan dari ESP32”.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Perangkat & koneksi */}
        <div className="flex items-center gap-3 pt-4">
          <p className="ui-eyebrow text-slate-400!">Perangkat &amp; koneksi</p>
          <span className="h-px flex-1 bg-slate-200" aria-hidden />
        </div>

        <section className="ui-card p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="ui-eyebrow">Koneksi Perangkat</p>
              <h2 className={sectionTitle}>Alamat server untuk ESP32</h2>
            </div>
            <span className={`ui-badge ring-1 ring-inset ${serverInfo?.ip ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-slate-100 text-slate-600 ring-slate-200"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${serverInfo?.ip ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden />
              {serverInfo?.ip ? "Deteksi otomatis aktif" : "Masukkan IP manual"}
            </span>
          </div>

          <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_1fr_auto]">
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">Alamat lokal (untuk ESP32 di jaringan yang sama)</p>
              <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-800">
                {serverInfo?.ip ? `http://${serverInfo.ip}:${serverInfo.port}` : "-"}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
              <p className="text-xs font-medium text-slate-500">URL publik (jika tersedia)</p>
              <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-800">{serverInfo?.publicUrl ?? "-"}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const txt = serverInfo?.ip ? `http://${serverInfo.ip}:${serverInfo.port}` : "";
                  if (txt) navigator.clipboard.writeText(txt);
                }}
                className="ui-btn-secondary py-2"
              >
                Salin lokal
              </button>
              <button
                onClick={() => {
                  const txt = serverInfo?.publicUrl ?? "";
                  if (txt) navigator.clipboard.writeText(txt);
                }}
                className="ui-btn-secondary py-2"
              >
                Salin publik
              </button>
            </div>
          </div>
        </section>

        <section className="ui-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="ui-eyebrow">Registrasi IP ESP32</p>
              <h2 className={sectionTitle}>Daftarkan perangkat yang akan terhubung</h2>
            </div>
            <button onClick={fetchDevices} className="ui-btn-secondary py-2">Refresh</button>
          </div>

          <div className="mt-5 grid gap-4 xl:grid-cols-[1.5fr_0.9fr]">
            <div className="grid content-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 md:grid-cols-[1fr_1fr_auto]">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Device ID</label>
                <input value={deviceIdInput} onChange={(e) => setDeviceIdInput(e.target.value)} placeholder="Contoh: ESP32-01" className="ui-input text-sm" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">IP Address ESP32</label>
                <input value={deviceIpInput} onChange={(e) => setDeviceIpInput(e.target.value)} placeholder="Contoh: 192.168.1.50" className="ui-input font-mono text-sm placeholder:font-sans" />
              </div>
              <div className="flex items-end gap-2">
                <button onClick={addDevice} disabled={busy} className="ui-btn-primary w-full md:w-auto">Simpan IP</button>
              </div>
              <p className="text-xs text-slate-500 md:col-span-3">Gunakan IP ini untuk menghubungkan ESP32 ke server web absensi pada jaringan yang sama.</p>
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-teal-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">ID Finger terakhir</p>
              <div className="mt-2 flex items-center gap-3">
                <span className="flex h-12 min-w-12 items-center justify-center rounded-xl bg-white px-3 font-mono text-xl font-bold text-emerald-700 shadow-sm ring-1 ring-emerald-100">
                  {latestFingerprint?.templateId ?? "-"}
                </span>
                <span className="text-sm text-slate-600">Template ID</span>
              </div>
              <p className="mt-3 text-sm font-medium text-slate-800">
                {latestFingerprintEmployee ? `Pegawai: ${latestFingerprintEmployee.name}` : "Belum ada finger yang terdaftar"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {latestFingerprint?.deviceId ? `Device: ${latestFingerprint.deviceId}` : "Device: belum ditetapkan"}
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="ui-table">
              <thead>
                <tr>
                  <th>Device ID</th>
                  <th>IP</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(devices).length === 0 ? (
                  <tr><td colSpan={3} className="py-6 text-center text-slate-500!">Belum ada perangkat terdaftar</td></tr>
                ) : (
                  Object.entries(devices).map(([id, ip]) => (
                    <tr key={id}>
                      <td className="font-semibold text-slate-900!">{id}</td>
                      <td className="font-mono">{ip}</td>
                      <td className="text-right">
                        <button onClick={() => navigator.clipboard.writeText(ip)} className="rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100">Salin IP</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
          </>
        )}
      </main>
    </div>
  );
}

type LocalIconProps = { className?: string };

function UserIcon({ className }: LocalIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </svg>
  );
}

function CrossIcon({ className }: LocalIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </svg>
  );
}
