-- Defensive migration: AgentRule was previously provisioned via `prisma db push`
-- on some environments, so create the enum/table only when missing, then add the
-- new schedule columns idempotently.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'AgentRuleTrigger') THEN
    CREATE TYPE "AgentRuleTrigger" AS ENUM ('EMAIL_RECEIVED', 'DOCUMENT_UPLOADED', 'SCHEDULED');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'AgentRule'
  ) THEN
    CREATE TABLE "AgentRule" (
      "id" TEXT NOT NULL,
      "userId" TEXT NOT NULL,
      "name" VARCHAR(120) NOT NULL,
      "instruction" TEXT NOT NULL,
      "trigger" "AgentRuleTrigger" NOT NULL DEFAULT 'EMAIL_RECEIVED',
      "filterKeyword" VARCHAR(160),
      "scheduleTime" VARCHAR(5),
      "scheduleTimezone" VARCHAR(64),
      "scheduleDaysOfWeek" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
      "isActive" BOOLEAN NOT NULL DEFAULT true,
      "lastTriggeredAt" TIMESTAMP(3),
      "triggerCount" INTEGER NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL,
      CONSTRAINT "AgentRule_pkey" PRIMARY KEY ("id")
    );
    CREATE INDEX "AgentRule_userId_isActive_trigger_idx"
      ON "AgentRule"("userId", "isActive", "trigger");
    ALTER TABLE "AgentRule"
      ADD CONSTRAINT "AgentRule_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "AgentRule" ADD COLUMN IF NOT EXISTS "scheduleTime" VARCHAR(5);
ALTER TABLE "AgentRule" ADD COLUMN IF NOT EXISTS "scheduleTimezone" VARCHAR(64);
ALTER TABLE "AgentRule"
  ADD COLUMN IF NOT EXISTS "scheduleDaysOfWeek" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
