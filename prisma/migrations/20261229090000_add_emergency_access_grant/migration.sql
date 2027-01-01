-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "EmergencyAccessStatus" AS ENUM ('IDLE', 'PENDING', 'GRANTED', 'DENIED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE "EmergencyAccessGrant" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "waitingPeriodDays" INTEGER NOT NULL DEFAULT 7,
    "grantDocuments" BOOLEAN NOT NULL DEFAULT true,
    "grantWealth" BOOLEAN NOT NULL DEFAULT true,
    "grantReminders" BOOLEAN NOT NULL DEFAULT true,
    "grantNotes" BOOLEAN NOT NULL DEFAULT false,
    "grantEmails" BOOLEAN NOT NULL DEFAULT false,
    "status" "EmergencyAccessStatus" NOT NULL DEFAULT 'IDLE',
    "requestedAt" TIMESTAMP(3),
    "unlocksAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "requestNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmergencyAccessGrant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmergencyAccessGrant_ownerId_contactId_key" ON "EmergencyAccessGrant"("ownerId", "contactId");

-- CreateIndex
CREATE INDEX "EmergencyAccessGrant_ownerId_idx" ON "EmergencyAccessGrant"("ownerId");

-- CreateIndex
CREATE INDEX "EmergencyAccessGrant_contactId_idx" ON "EmergencyAccessGrant"("contactId");

-- CreateIndex
CREATE INDEX "EmergencyAccessGrant_status_unlocksAt_idx" ON "EmergencyAccessGrant"("status", "unlocksAt");

-- AddForeignKey
ALTER TABLE "EmergencyAccessGrant" ADD CONSTRAINT "EmergencyAccessGrant_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyAccessGrant" ADD CONSTRAINT "EmergencyAccessGrant_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
