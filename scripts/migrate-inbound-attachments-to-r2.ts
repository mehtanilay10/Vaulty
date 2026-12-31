import "dotenv/config";

import { prisma } from "../src/lib/prisma";
import { buildEmailAttachmentR2Key, isR2Configured, uploadToR2 } from "../src/lib/storage/r2";

async function main() {
  if (!isR2Configured()) {
    console.error(
      "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME.",
    );
    process.exit(1);
  }

  const keepDb = process.argv.includes("--keep-db");
  const dryRun = process.argv.includes("--dry-run");
  const batchSize = 25;

  const totalCount = await prisma.inboundEmailAttachment.count();
  console.log(
    `[r2-migrate] Found ${totalCount} InboundEmailAttachment row(s) in PostgreSQL.${dryRun ? " (DRY RUN)" : ""}`,
  );

  let migrated = 0;
  let bytesFreed = 0;
  let failed = 0;
  let cursorId: string | undefined;

  while (true) {
    const rows = await prisma.inboundEmailAttachment.findMany({
      take: batchSize,
      ...(cursorId ? { skip: 1, cursor: { id: cursorId } } : {}),
      orderBy: { id: "asc" },
    });

    if (rows.length === 0) break;
    cursorId = rows[rows.length - 1].id;

    for (const row of rows) {
      try {
        if (dryRun) {
          console.log(
            `[r2-migrate] [DRY-RUN] Would migrate ${row.id} (${row.filename}, ${row.sizeBytes} bytes) for user ${row.userId}`,
          );
          migrated++;
          bytesFreed += row.sizeBytes;
          continue;
        }

        // Ensure a parent EmailMessage exists
        let email = await prisma.emailMessage.findUnique({
          where: {
            ownerId_emailMessageId: {
              ownerId: row.userId,
              emailMessageId: row.emailMessageId,
            },
          },
          select: { id: true },
        });

        if (!email) {
          email = await prisma.emailMessage.create({
            data: {
              ownerId: row.userId,
              emailMessageId: row.emailMessageId,
              sourceProvider: "FORWARDING",
              fromAddress: "unknown",
              subject: row.filename,
              receivedAt: row.createdAt,
              isRead: true,
              hasAttachments: true,
            },
            select: { id: true },
          });
        }

        let attachment = await prisma.emailAttachment.findFirst({
          where: {
            ownerId: row.userId,
            emailId: email.id,
            filename: row.filename,
          },
          select: { id: true, r2Key: true },
        });

        if (!attachment) {
          attachment = await prisma.emailAttachment.create({
            data: {
              ownerId: row.userId,
              emailId: email.id,
              filename: row.filename,
              mimeType: row.mimeType,
              sizeBytes: row.sizeBytes,
            },
            select: { id: true, r2Key: true },
          });
        }

        if (!attachment.r2Key) {
          const key = buildEmailAttachmentR2Key(row.userId, email.id, attachment.id, row.filename);
          const uploaded = await uploadToR2(key, Buffer.from(row.data), row.mimeType);
          await prisma.emailAttachment.update({
            where: { id: attachment.id },
            data: {
              r2Key: uploaded.key,
              r2Bucket: uploaded.bucket,
            },
          });
        }

        if (!keepDb) {
          await prisma.inboundEmailAttachment.delete({
            where: { id: row.id },
          });
        }

        migrated++;
        bytesFreed += row.sizeBytes;
        console.log(
          `[r2-migrate] Migrated ${row.id} -> R2 (${row.filename}, ${row.sizeBytes} bytes)`,
        );
      } catch (err) {
        failed++;
        console.error(
          `[r2-migrate] Failed migrating ${row.id}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  console.log(
    `[r2-migrate] Done. Migrated: ${migrated}, Failed: ${failed}, Bytes ${keepDb ? "copied" : "freed from Postgres"}: ${bytesFreed}`,
  );
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error("[r2-migrate] Fatal error:", err);
  process.exit(1);
});
