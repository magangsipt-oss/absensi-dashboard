-- AlterTable
ALTER TABLE "employees" ADD COLUMN "pinHash" TEXT,
ADD COLUMN "pinFailedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "pinLockedUntil" TIMESTAMP(3);
