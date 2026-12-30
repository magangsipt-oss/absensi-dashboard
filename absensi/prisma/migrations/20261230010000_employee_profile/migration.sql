-- AlterTable
ALTER TABLE "employees" ADD COLUMN     "passwordHash" TEXT,
ADD COLUMN     "photoKey" TEXT,
ADD COLUMN     "photoMime" VARCHAR(40),
ADD COLUMN     "photoUpdatedAt" TIMESTAMP(3);
