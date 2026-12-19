-- Optional active BRH Books subscription tier (free, standard, professional, premium, elite, ultimate).
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "subscription_plan" text;
