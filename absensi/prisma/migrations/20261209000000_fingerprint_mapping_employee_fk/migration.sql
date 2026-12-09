-- Lepas mapping yang menunjuk pegawai yang sudah tidak ada (agar FK bisa dipasang).
UPDATE "fingerprint_mappings" m
SET "employeeId" = NULL
WHERE m."employeeId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "employees" e WHERE e."id" = m."employeeId");

-- CreateIndex
CREATE INDEX "fingerprint_mappings_employeeId_idx" ON "fingerprint_mappings"("employeeId");

-- AddForeignKey
ALTER TABLE "fingerprint_mappings" ADD CONSTRAINT "fingerprint_mappings_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
