-- Item dates (manufacture & expiry) and default sale discounts (percentage & flat sale rate discount).
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "manufacture_date" text NOT NULL DEFAULT '';
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "expiry_date" text NOT NULL DEFAULT '';
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "discount_percent" text NOT NULL DEFAULT '0';
ALTER TABLE "items" ADD COLUMN IF NOT EXISTS "sale_rate_discount" text NOT NULL DEFAULT '0.00';

