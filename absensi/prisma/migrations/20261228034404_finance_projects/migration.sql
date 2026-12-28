-- CreateTable
CREATE TABLE "finance_projects" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_expenses" (
    "id" SERIAL NOT NULL,
    "projectId" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "amount" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "finance_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_receipts" (
    "id" SERIAL NOT NULL,
    "expenseId" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "finance_projects_name_key" ON "finance_projects"("name");

-- CreateIndex
CREATE INDEX "finance_expenses_projectId_date_idx" ON "finance_expenses"("projectId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "finance_receipts_storageKey_key" ON "finance_receipts"("storageKey");

-- CreateIndex
CREATE INDEX "finance_receipts_expenseId_idx" ON "finance_receipts"("expenseId");

-- AddForeignKey
ALTER TABLE "finance_expenses" ADD CONSTRAINT "finance_expenses_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "finance_projects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "finance_receipts" ADD CONSTRAINT "finance_receipts_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "finance_expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Project contoh
INSERT INTO "finance_projects" ("name", "description") VALUES ('Bor Auger', 'Pengeluaran project Bor Auger') ON CONFLICT ("name") DO NOTHING;
