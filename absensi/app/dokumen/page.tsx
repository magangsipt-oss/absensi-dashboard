"use client";

import { ComingSoon, DocumentIcon } from "../_components/portal";

export default function DocumentsPage() {
  return (
    <ComingSoon
      title="Surat / Doc"
      description="Tempat mengakses, mengunduh, dan mengunggah surat serta dokumen pekerjaan. Fitur ini sedang disiapkan."
      icon={<DocumentIcon className="h-7 w-7" />}
      tone="sky"
      planned={[
        "Daftar surat dan dokumen kantor",
        "Unduh dokumen dengan satu klik",
        "Unggah dokumen pribadi pegawai",
        "Hanya pegawai yang sudah masuk yang bisa mengakses",
      ]}
    />
  );
}
