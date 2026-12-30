-- CreateTable
CREATE TABLE "finance_expense_items" (
    "id" SERIAL NOT NULL,
    "expenseId" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "name" TEXT NOT NULL DEFAULT '',
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitPrice" INTEGER NOT NULL DEFAULT 0,
    "amount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "finance_expense_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "finance_expense_items_expenseId_position_idx" ON "finance_expense_items"("expenseId", "position");

-- AddForeignKey
ALTER TABLE "finance_expense_items" ADD CONSTRAINT "finance_expense_items_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "finance_expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data lama: tiap baris pengeluaran menjadi nota berisi 1 barang.
INSERT INTO "finance_expense_items" ("expenseId", "position", "name", "quantity", "unitPrice", "amount")
SELECT "id", 0, "description", "quantity", "unitPrice", "amount"
FROM "finance_expenses"
WHERE "description" <> '' OR "unitPrice" <> 0 OR "amount" <> 0;

-- Keterangan lama sudah pindah ke nama barang; kolom nota dipakai untuk toko / keterangan nota.
UPDATE "finance_expenses" SET "description" = '', "quantity" = 1, "unitPrice" = "amount"
WHERE "id" IN (SELECT "expenseId" FROM "finance_expense_items");
