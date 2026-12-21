-- Subscription billing metadata: billing cycle, status, amount (INR), purchase & renewal timestamps, payment reference, and admin notes.
CREATE TABLE IF NOT EXISTS "user_subscriptions" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "plan" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "billing_cycle" text;
ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "status" text;
ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "amount_inr" integer;
ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "purchased_at" timestamp;
ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;
ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "payment_reference" text;
ALTER TABLE "user_subscriptions" ADD COLUMN IF NOT EXISTS "notes" text;
