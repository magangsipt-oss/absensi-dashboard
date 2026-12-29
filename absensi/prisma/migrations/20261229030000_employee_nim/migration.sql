-- AlterTable
ALTER TABLE "employees" ADD COLUMN "nim" VARCHAR(30);

-- CreateIndex
CREATE UNIQUE INDEX "employees_nim_key" ON "employees"("nim");
