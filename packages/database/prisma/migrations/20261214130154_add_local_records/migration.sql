-- CreateTable
CREATE TABLE "LocalRecord" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LocalRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LocalRecord_key_key" ON "LocalRecord"("key");

-- CreateIndex
CREATE INDEX "LocalRecord_kind_updatedAt_idx" ON "LocalRecord"("kind", "updatedAt" DESC);
