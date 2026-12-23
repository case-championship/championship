BEGIN;
CREATE TABLE IF NOT EXISTS vas_app.telegram_links (
  client_id bigint PRIMARY KEY REFERENCES public.clients(id) ON DELETE CASCADE,
  chat_id bigint UNIQUE CHECK(chat_id > 0),
  token_hash text UNIQUE,
  expires_at timestamptz,
  CHECK ((chat_id IS NOT NULL AND token_hash IS NULL AND expires_at IS NULL)
      OR (chat_id IS NULL AND token_hash IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS vas_app.telegram_cursor (
  bot_id bigint PRIMARY KEY, next_update bigint NOT NULL DEFAULT 0
);

-- No addresses, phone numbers, chat IDs or message bodies in the reminder queue.
CREATE TABLE IF NOT EXISTS vas_app.visit_reminders (
  booking_key text NOT NULL,
  channel text NOT NULL CHECK (channel IN ('email','telegram')),
  starts_at timestamptz NOT NULL,
  next_attempt_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 8),
  sent_at timestamptz,
  skipped_at timestamptz,
  PRIMARY KEY (booking_key,channel)
);
CREATE INDEX IF NOT EXISTS visit_reminders_due ON vas_app.visit_reminders(next_attempt_at)
  WHERE sent_at IS NULL AND skipped_at IS NULL;
-- Include existing online bookings. The original demonstration dump uses a-... keys.
WITH booked AS (
  SELECT COALESCE('group-' || gm.group_id::text, 'visit-' || i.visit_key) AS booking_key,
         min(a.starts_at) AS starts_at
    FROM public.appointments a
    JOIN vas_app.appointment_info i ON i.appointment_id=a.id
    LEFT JOIN vas_app.group_members gm ON gm.appointment_id=a.id
   WHERE a.status_id IN (1,2) AND i.visit_key NOT LIKE 'a-%'
   GROUP BY 1 HAVING min(a.starts_at)>now()
)
INSERT INTO vas_app.visit_reminders(booking_key,channel,starts_at,next_attempt_at)
 SELECT booking_key,channel,starts_at,starts_at-interval '24 hours'
 FROM booked CROSS JOIN (VALUES('email'),('telegram')) AS deliveries(channel)
 ON CONFLICT DO NOTHING;
COMMIT;
