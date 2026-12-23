-- Optional alternative HTML representation; plain text is retained for every pending message.
BEGIN;
ALTER TABLE vas_app.email_outbox ADD COLUMN IF NOT EXISTS html_body text;

-- Old PINs no longer activate accounts. Invalidate only pending PIN letters,
-- without affecting visits or new activation links on subsequent startups.
UPDATE vas_app.email_outbox
SET failed_at = clock_timestamp(), last_error = 'legacy-code-retired',
    subject = NULL, body = NULL, html_body = NULL
WHERE kind = 'verification'
  AND subject = 'VAS’ · Код подтверждения почты'
  AND sent_at IS NULL AND failed_at IS NULL;
COMMIT;
