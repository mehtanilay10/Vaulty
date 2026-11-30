-- AlterTable
ALTER TABLE "WealthAccount" ALTER COLUMN "expiryNotifyDaysBefore" SET DEFAULT ARRAY[7, 0]::INTEGER[];
