-- Promote share permission columns from free-text to enums.

DO $$ BEGIN
  CREATE TYPE "FolderSharePermission" AS ENUM ('READ_ONLY');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "VaultSharePermission" AS ENUM ('READ_ONLY', 'FULL_ACCESS');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "FolderShare" ALTER COLUMN "permission" DROP DEFAULT;
ALTER TABLE "FolderShare"
  ALTER COLUMN "permission" TYPE "FolderSharePermission"
  USING ("permission"::"FolderSharePermission");
ALTER TABLE "FolderShare" ALTER COLUMN "permission" SET DEFAULT 'READ_ONLY';

ALTER TABLE "VaultShare" ALTER COLUMN "permission" DROP DEFAULT;
ALTER TABLE "VaultShare"
  ALTER COLUMN "permission" TYPE "VaultSharePermission"
  USING ("permission"::"VaultSharePermission");
ALTER TABLE "VaultShare" ALTER COLUMN "permission" SET DEFAULT 'READ_ONLY';
