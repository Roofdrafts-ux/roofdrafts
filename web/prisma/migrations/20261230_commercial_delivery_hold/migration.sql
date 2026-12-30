-- Owner-directed production hold; preserve existing delivered orders and artifacts.
CREATE OR REPLACE FUNCTION roofdrafts_enforce_commercial_delivery_hold()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'DELIVERED' THEN
      RAISE EXCEPTION 'Commercial delivery disabled' USING ERRCODE = '55000';
    END IF;
  ELSIF NEW.status = 'DELIVERED' AND OLD.status IS DISTINCT FROM NEW.status THEN
    RAISE EXCEPTION 'Commercial delivery disabled' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'orders'::regclass AND tgname = 'roofdrafts_commercial_delivery_hold') THEN
    CREATE TRIGGER roofdrafts_commercial_delivery_hold
      BEFORE INSERT OR UPDATE OF status ON "orders"
      FOR EACH ROW EXECUTE FUNCTION roofdrafts_enforce_commercial_delivery_hold();
  END IF;
END $$;
