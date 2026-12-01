-- Add physical and real-asset WealthAccountType values (Home/Real Estate, Gold, Silver, Jewellery, Vehicle, Collectible)
ALTER TYPE "WealthAccountType" ADD VALUE IF NOT EXISTS 'REAL_ESTATE';
ALTER TYPE "WealthAccountType" ADD VALUE IF NOT EXISTS 'GOLD';
ALTER TYPE "WealthAccountType" ADD VALUE IF NOT EXISTS 'SILVER';
ALTER TYPE "WealthAccountType" ADD VALUE IF NOT EXISTS 'JEWELLERY';
ALTER TYPE "WealthAccountType" ADD VALUE IF NOT EXISTS 'VEHICLE';
ALTER TYPE "WealthAccountType" ADD VALUE IF NOT EXISTS 'COLLECTIBLE';
