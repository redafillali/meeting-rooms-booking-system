-- TRUNCATE bypasses row-level triggers, so the append-only guard needs its own statement trigger.
CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON "audit_log"
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_append_only();
