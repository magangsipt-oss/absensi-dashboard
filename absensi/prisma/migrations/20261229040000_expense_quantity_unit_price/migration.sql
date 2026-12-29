-- AlterTable
ALTER TABLE "finance_expenses" ADD COLUMN "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
ADD COLUMN "unitPrice" INTEGER NOT NULL DEFAULT 0;

-- Baris lama: 1 x jumlah lama, supaya total tidak berubah.
UPDATE "finance_expenses" SET "unitPrice" = "amount";
