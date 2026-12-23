-- Existing clients keep access. Only the first ADD supplies true to existing rows;
-- changing the column default never changes rows, including on repeated startup.
BEGIN;
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS is_activated boolean NOT NULL DEFAULT true;
ALTER TABLE public.clients ALTER COLUMN is_activated SET DEFAULT false;
ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS activation_token_hash text CHECK (activation_token_hash ~ '^[0-9a-f]{64}$'),
  ADD COLUMN IF NOT EXISTS activation_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS activation_challenge_id uuid,
  ADD COLUMN IF NOT EXISTS activation_email text,
  ADD COLUMN IF NOT EXISTS activation_branch_slug text CHECK (activation_branch_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD COLUMN IF NOT EXISTS activation_last_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS activation_window_start timestamptz,
  ADD COLUMN IF NOT EXISTS activation_send_count smallint NOT NULL DEFAULT 0 CHECK (activation_send_count BETWEEN 0 AND 5);

CREATE UNIQUE INDEX IF NOT EXISTS clients_activation_token
    ON public.clients(activation_token_hash) WHERE activation_token_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS clients_activation_challenge
    ON public.clients(activation_challenge_id) WHERE activation_challenge_id IS NOT NULL;
COMMENT ON COLUMN public.clients.activation_token_hash IS
    'SHA-256 of a 256-bit one-time activation link token; cleared atomically on activation.';
COMMIT;
