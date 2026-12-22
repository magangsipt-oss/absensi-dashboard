"use client";

import { ComingSoon, RequestIcon } from "../_components/portal";

export default function RequestsPage() {
  return (
    <ComingSoon
      title="Pengajuan"
      description="Buat dan pantau pengajuan izin, cuti, sakit, atau lembur. Fitur ini sedang disiapkan."
      icon={<RequestIcon className="h-7 w-7" />}
      tone="amber"
      planned={[
        "Form pengajuan izin, cuti, sakit, dan lembur",
        "Lampiran surat dokter atau dokumen pendukung",
        "Admin menyetujui atau menolak pengajuan",
        "Pengajuan yang disetujui otomatis masuk rekap absensi",
      ]}
    />
  );
}
