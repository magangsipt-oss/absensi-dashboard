-- CreateTable
CREATE TABLE "phl_credits" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "days" INTEGER NOT NULL,
    "workDate" DATE,
    "note" VARCHAR(300) NOT NULL DEFAULT '',
    "createdBy" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "phl_credits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "phl_credits_employeeId_createdAt_idx" ON "phl_credits"("employeeId", "createdAt");

-- AddForeignKey
ALTER TABLE "phl_credits" ADD CONSTRAINT "phl_credits_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
