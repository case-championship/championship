-- A reminder is an outbox job, not a second booking. No historical records are mailed on upgrade.
BEGIN;
DO $kind$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vas_app.email_outbox'::regclass
                AND conname='email_outbox_kind_with_reminder') THEN
  ALTER TABLE vas_app.email_outbox DROP CONSTRAINT IF EXISTS email_outbox_kind_check;
  ALTER TABLE vas_app.email_outbox ADD CONSTRAINT email_outbox_kind_with_reminder
   CHECK (kind IN ('verification','appointment','reminder'));
 END IF;
END $kind$;
ALTER TABLE vas_app.email_outbox
  ADD COLUMN IF NOT EXISTS reminder_key text,
  ADD COLUMN IF NOT EXISTS reminder_start timestamptz,
  ADD COLUMN IF NOT EXISTS reminder_owner bigint REFERENCES public.clients(id) ON DELETE CASCADE;
DO $migration$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='vas_app.email_outbox'::regclass AND conname='reminder_identity') THEN
  ALTER TABLE vas_app.email_outbox ADD CONSTRAINT reminder_identity CHECK
   ((kind='reminder' AND reminder_key IS NOT NULL AND reminder_start IS NOT NULL AND reminder_owner IS NOT NULL)
    OR (kind<>'reminder' AND num_nonnulls(reminder_key,reminder_start,reminder_owner)=0));
 END IF;
END $migration$;
CREATE UNIQUE INDEX IF NOT EXISTS reminder_visit_time ON vas_app.email_outbox(reminder_key,reminder_start) WHERE kind='reminder';
COMMIT;
