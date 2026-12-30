ALTER TABLE "users"
  ADD COLUMN "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN "loginCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "isTestAccount" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "marketingEmailOptIn" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "marketingEmailConsentAt" TIMESTAMP(3);

CREATE INDEX "users_lastLoginAt_idx" ON "users"("lastLoginAt");

-- Reserved testing domains cannot be real customer inboxes.
UPDATE "users" SET "isTestAccount" = true
WHERE lower(split_part("email", '@', 2)) ~ '(\.(example|invalid|test|localhost)$|^(example\.(com|net|org)|localhost)$)';
