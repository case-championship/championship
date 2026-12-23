-- Семейная запись: только новые таблицы приложения. Исходные public.* и их EXCLUDE не изменяются.
BEGIN;
CREATE TABLE IF NOT EXISTS vas_app.family_dependents (
 client_id bigint PRIMARY KEY REFERENCES public.clients(id) ON DELETE CASCADE,
 owner_id bigint NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
 slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 4),
 kind text NOT NULL CHECK (kind IN ('guest','child')),
 CHECK (client_id <> owner_id), UNIQUE(owner_id,slot,kind)
);
CREATE TABLE IF NOT EXISTS vas_app.booking_groups (
 id text PRIMARY KEY, owner_id bigint NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
 branch_id bigint NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
 mode text NOT NULL CHECK (mode IN ('family','child')), together boolean NOT NULL,
 member_count smallint NOT NULL CHECK (member_count BETWEEN 2 AND 5),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK (mode <> 'child' OR (member_count=2 AND together))
);
CREATE TABLE IF NOT EXISTS vas_app.group_members (
 group_id text NOT NULL REFERENCES vas_app.booking_groups(id) ON DELETE RESTRICT,
 member_index smallint NOT NULL CHECK (member_index BETWEEN 0 AND 4),
 client_id bigint NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
 appointment_id bigint NOT NULL UNIQUE REFERENCES public.appointments(id) ON DELETE RESTRICT,
 visit_key text NOT NULL UNIQUE, kind text NOT NULL CHECK (kind IN ('owner','guest','parent','child')),
 label text NOT NULL, PRIMARY KEY(group_id,member_index), UNIQUE(group_id,client_id),
 CHECK ((member_index=0) = (kind IN ('owner','parent')))
);
CREATE TABLE IF NOT EXISTS vas_app.cancellation_releases (
 appointment_id bigint PRIMARY KEY REFERENCES public.appointments(id) ON DELETE CASCADE,
 released_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 cancelled_by_role text NOT NULL CHECK (cancelled_by_role IN ('client','employee','master','host','admin'))
);
COMMIT;
