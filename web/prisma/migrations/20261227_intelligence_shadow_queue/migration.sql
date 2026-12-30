CREATE TABLE IF NOT EXISTS intelligence_jobs (
  id TEXT PRIMARY KEY, "inputHash" TEXT NOT NULL UNIQUE, "orderId" TEXT NOT NULL,
  "requestedBy" TEXT NOT NULL, input JSONB NOT NULL, status TEXT NOT NULL DEFAULT 'QUEUED',
  priority INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
  "workerId" TEXT, "leaseToken" TEXT, "leaseUntil" TIMESTAMP(3), result JSONB, error TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "intelligence_jobs_status_priority_createdAt_idx" ON intelligence_jobs(status, priority, "createdAt");
CREATE TABLE IF NOT EXISTS intelligence_events (
  id TEXT PRIMARY KEY, "jobId" TEXT NOT NULL REFERENCES intelligence_jobs(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  action TEXT NOT NULL, actor TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "intelligence_events_jobId_createdAt_idx" ON intelligence_events("jobId", "createdAt");
CREATE TABLE IF NOT EXISTS intelligence_workers (
  id TEXT PRIMARY KEY, model TEXT NOT NULL, "lastSeen" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
