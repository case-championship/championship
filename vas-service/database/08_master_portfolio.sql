-- Only additions to vas_app; no sample works, fabricated reviews or changes to appointments.
BEGIN;
CREATE TABLE IF NOT EXISTS vas_app.portfolio_works (
 id uuid PRIMARY KEY,
 master_id bigint NOT NULL REFERENCES public.masters(id) ON DELETE CASCADE,
 slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 12),
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
 description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
 mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','image/webp')),
 photo bytea NOT NULL CHECK (octet_length(photo) BETWEEN 1 AND 358400),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(master_id,slot)
);
CREATE TABLE IF NOT EXISTS vas_app.master_review_comments (
 rating_id bigint PRIMARY KEY REFERENCES public.master_ratings(id) ON DELETE CASCADE,
 comment text NOT NULL CHECK (char_length(btrim(comment)) BETWEEN 1 AND 500)
);
COMMIT;
