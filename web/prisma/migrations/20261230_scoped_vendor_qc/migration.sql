ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'VENDOR' BEFORE 'ADMIN';
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'QC_REVIEWER' BEFORE 'ADMIN';
ALTER TABLE "orders" ADD COLUMN "assignedReviewerId" TEXT,
 ADD COLUMN "qcApprovedById" TEXT,
 ADD COLUMN "qcApprovedAt" TIMESTAMP(3),
 ADD COLUMN "qcApprovedModelAt" TIMESTAMP(3);
ALTER TABLE "orders" ADD CONSTRAINT "orders_assignedReviewerId_fkey" FOREIGN KEY ("assignedReviewerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "orders_assignedReviewerId_idx" ON "orders"("assignedReviewerId");
