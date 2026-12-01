-- Cross-Module Linking: Documents <-> Wealth Accounts / Transactions <-> Reminders

ALTER TABLE "WealthTransaction" ADD COLUMN IF NOT EXISTS "documentId" TEXT;
CREATE INDEX IF NOT EXISTS "WealthTransaction_documentId_idx" ON "WealthTransaction"("documentId");

DO $$ BEGIN
  ALTER TABLE "WealthTransaction"
    ADD CONSTRAINT "WealthTransaction_documentId_fkey"
    FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "WealthAccountDocument" (
  "id" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "documentId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WealthAccountDocument_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "WealthAccountDocument_accountId_documentId_key"
  ON "WealthAccountDocument"("accountId", "documentId");
CREATE INDEX IF NOT EXISTS "WealthAccountDocument_accountId_idx"
  ON "WealthAccountDocument"("accountId");
CREATE INDEX IF NOT EXISTS "WealthAccountDocument_documentId_idx"
  ON "WealthAccountDocument"("documentId");

DO $$ BEGIN
  ALTER TABLE "WealthAccountDocument"
    ADD CONSTRAINT "WealthAccountDocument_accountId_fkey"
    FOREIGN KEY ("accountId") REFERENCES "WealthAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WealthAccountDocument"
    ADD CONSTRAINT "WealthAccountDocument_documentId_fkey"
    FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "Reminder" ADD COLUMN IF NOT EXISTS "documentId" TEXT;
ALTER TABLE "Reminder" ADD COLUMN IF NOT EXISTS "wealthAccountId" TEXT;

CREATE INDEX IF NOT EXISTS "Reminder_documentId_idx" ON "Reminder"("documentId");
CREATE INDEX IF NOT EXISTS "Reminder_wealthAccountId_idx" ON "Reminder"("wealthAccountId");

DO $$ BEGIN
  ALTER TABLE "Reminder"
    ADD CONSTRAINT "Reminder_documentId_fkey"
    FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Reminder"
    ADD CONSTRAINT "Reminder_wealthAccountId_fkey"
    FOREIGN KEY ("wealthAccountId") REFERENCES "WealthAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
