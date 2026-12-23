-- Only public self-registration needs a code. Existing users and staff are not relabelled as verified.
BEGIN;
CREATE TABLE IF NOT EXISTS vas_app.pending_registrations (
 email text PRIMARY KEY, challenge_id uuid NOT NULL UNIQUE,
 name text NOT NULL, phone text NOT NULL, password_hash text NOT NULL,
 consent_version text NOT NULL, registered_at timestamptz NOT NULL,
 code_hash text NOT NULL, expires_at timestamptz NOT NULL,
 attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 last_sent_at timestamptz NOT NULL, window_start timestamptz NOT NULL,
 send_count smallint NOT NULL CHECK(send_count BETWEEN 1 AND 5)
);
CREATE INDEX IF NOT EXISTS pending_registration_age ON vas_app.pending_registrations(registered_at);
CREATE TABLE IF NOT EXISTS vas_app.verified_emails (
 client_id bigint PRIMARY KEY REFERENCES public.clients(id) ON DELETE CASCADE,
 email text NOT NULL, verified_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
COMMIT;
