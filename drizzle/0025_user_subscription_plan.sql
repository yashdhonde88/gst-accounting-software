-- Per-user subscription tier for unlocking GST tools (kept separate from Better Auth's `user` table).
CREATE TABLE IF NOT EXISTS "user_subscriptions" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "plan" text,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
