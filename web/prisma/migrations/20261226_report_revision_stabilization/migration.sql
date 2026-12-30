-- Additive only; never run against an environment without explicit release approval.
ALTER TABLE "roof_models" ADD COLUMN IF NOT EXISTS "sourceEvidence" JSONB;
CREATE TABLE IF NOT EXISTS "report_revisions" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "number" INTEGER NOT NULL,
  "reportData" JSONB NOT NULL,
  "modelData" JSONB NOT NULL,
  "geometrySha256" TEXT NOT NULL,
  "pdf" BYTEA NOT NULL,
  "pdfSha256" TEXT NOT NULL,
  "geometrySchemaVersion" TEXT NOT NULL,
  "templateVersion" TEXT NOT NULL,
  "provenance" JSONB NOT NULL,
  "verifiedById" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "deliveredById" TEXT,
  "capturedById" TEXT NOT NULL,
  "approvalStatus" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "deliveredAt" TIMESTAMP(3),
  "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "report_revisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "report_revisions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "report_revisions_orderId_number_key" ON "report_revisions"("orderId","number");

-- Prisma db push cannot represent these checks/triggers. Install this SQL
-- during the approved schema change and in isolated fixture tests.
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='report_revisions'::regclass AND conname='report_revisions_integrity_check') THEN
  ALTER TABLE "report_revisions" ADD CONSTRAINT "report_revisions_integrity_check" CHECK (
    "number">0 AND length("pdf") BETWEEN 5 AND 20000000 AND
    "pdfSha256" = encode(sha256("pdf"),'hex') AND "geometrySha256" ~ '^[a-f0-9]{64}$' AND
    "origin" IN ('DELIVERY','RETROSPECTIVE','LEGACY_ORIGINAL_ATTESTED') AND
    ("origin"<>'DELIVERY' OR ("approvalStatus"='APPROVED' AND "verifiedById" IS NOT NULL AND "deliveredById" IS NOT NULL AND "verifiedById"<>"deliveredById" AND "deliveredAt" IS NOT NULL))
  );
 END IF;
END $$;

CREATE OR REPLACE FUNCTION roofdrafts_reject_report_revision_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Delivered report revisions are immutable' USING ERRCODE='55000';
END;
$$;
DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='report_revisions'::regclass AND tgname='report_revision_immutable') THEN
  CREATE TRIGGER report_revision_immutable BEFORE UPDATE OR DELETE ON "report_revisions"
  FOR EACH ROW EXECUTE FUNCTION roofdrafts_reject_report_revision_mutation();
 END IF;
END $$;

DO $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='report_revisions'::regclass AND tgname='report_revision_no_truncate') THEN
  CREATE TRIGGER report_revision_no_truncate BEFORE TRUNCATE ON "report_revisions"
  FOR EACH STATEMENT EXECUTE FUNCTION roofdrafts_reject_report_revision_mutation();
 END IF;
END $$;
