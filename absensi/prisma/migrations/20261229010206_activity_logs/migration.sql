-- CreateTable
CREATE TABLE "activity_logs" (
    "id" SERIAL NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "actorType" VARCHAR(20) NOT NULL,
    "actorName" VARCHAR(120) NOT NULL,
    "message" VARCHAR(300) NOT NULL,
    "ip" VARCHAR(64),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activity_logs_createdAt_idx" ON "activity_logs"("createdAt");

-- CreateIndex
CREATE INDEX "activity_logs_category_createdAt_idx" ON "activity_logs"("category", "createdAt");

-- CreateIndex
CREATE INDEX "activity_logs_action_createdAt_idx" ON "activity_logs"("action", "createdAt");
