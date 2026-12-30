-- Newly introduced private tables must never be exposed by Supabase Data API.
ALTER TABLE "report_revisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "intelligence_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "intelligence_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "intelligence_workers" ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE api_role TEXT;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.report_revisions, public.intelligence_jobs, public.intelligence_events, public.intelligence_workers FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
