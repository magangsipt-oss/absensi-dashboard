-- CreateTable
CREATE TABLE "admin_profiles" (
    "adminId" INTEGER NOT NULL,
    "displayName" VARCHAR(80),
    "passwordHash" TEXT,
    "email" VARCHAR(200),
    "emailVerifiedAt" TIMESTAMP(3),
    "pendingEmail" VARCHAR(200),
    "emailTokenHash" VARCHAR(64),
    "emailTokenExpiresAt" TIMESTAMP(3),
    "emailSentAt" TIMESTAMP(3),
    "notifyEmail" BOOLEAN NOT NULL DEFAULT true,
    "photoKey" TEXT,
    "photoMime" VARCHAR(40),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_profiles_pkey" PRIMARY KEY ("adminId")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_profiles_emailTokenHash_key" ON "admin_profiles"("emailTokenHash");
