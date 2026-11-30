-- Consolidate legacy VOUCHER accounts into GIFT_CARD ("Gift Card / Voucher")
UPDATE "WealthAccount" SET "type" = 'GIFT_CARD' WHERE "type" = 'VOUCHER';
