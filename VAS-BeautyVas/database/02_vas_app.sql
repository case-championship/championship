-- Надстройка для public из beauty_vas. Не копирует справочники и строки записей.
BEGIN;
CREATE SCHEMA IF NOT EXISTS vas_app;
CREATE TABLE IF NOT EXISTS vas_app.branch_links (
 branch_id bigint PRIMARY KEY REFERENCES public.branches ON DELETE CASCADE,
 slug text NOT NULL UNIQUE CHECK(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
CREATE TABLE IF NOT EXISTS vas_app.branch_services (
 branch_id bigint REFERENCES public.branches ON DELETE CASCADE,
 service_id bigint REFERENCES public.services ON DELETE CASCADE,
 public_key text NOT NULL UNIQUE, category text, title_override text,
 display_order integer NOT NULL, active boolean NOT NULL, archived_at timestamptz,
 PRIMARY KEY (branch_id,service_id)
);
CREATE TABLE IF NOT EXISTS vas_app.master_options (
 master_id bigint PRIMARY KEY REFERENCES public.masters ON DELETE CASCADE,
 active boolean NOT NULL, archived_at timestamptz
);
-- Старый тариф нужен внешнему ключу appointments даже после удаления из прайса.
CREATE TABLE IF NOT EXISTS vas_app.inactive_rates (
 master_id bigint, service_id bigint, PRIMARY KEY(master_id,service_id),
 FOREIGN KEY(master_id,service_id) REFERENCES public.master_services(master_id,service_id)
 ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS vas_app.client_options (
 client_id bigint PRIMARY KEY REFERENCES public.clients ON DELETE CASCADE,
 active boolean NOT NULL, archived_at timestamptz
);
CREATE TABLE IF NOT EXISTS vas_app.employee_options (
 employee_id bigint PRIMARY KEY REFERENCES public.employees ON DELETE CASCADE,
 active boolean NOT NULL, archived_at timestamptz,
 is_host boolean NOT NULL DEFAULT false,
 master_id bigint REFERENCES public.masters ON DELETE RESTRICT,
 CHECK (NOT is_host OR master_id IS NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_master_account ON vas_app.employee_options(master_id)
 WHERE archived_at IS NULL AND master_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS vas_app.appointment_info (
 appointment_id bigint PRIMARY KEY REFERENCES public.appointments ON DELETE CASCADE,
 visit_key text NOT NULL, position integer NOT NULL CHECK(position>0),
 booked_price numeric(10,2) NOT NULL CHECK(booked_price>=0),
 service_title text NOT NULL, master_name text NOT NULL,
 master_finished boolean NOT NULL DEFAULT false, UNIQUE(visit_key,position)
);
CREATE TABLE IF NOT EXISTS vas_app.review_links (
 appointment_id bigint PRIMARY KEY REFERENCES public.appointments ON DELETE CASCADE,
 master_rating_id bigint UNIQUE REFERENCES public.master_ratings ON DELETE SET NULL,
 client_rating_id bigint UNIQUE REFERENCES public.client_punctuality_ratings ON DELETE SET NULL,
 client_politeness smallint CHECK(client_politeness BETWEEN 1 AND 5)
);
CREATE TABLE IF NOT EXISTS vas_app.sessions (
 token_hash text PRIMARY KEY, client_id bigint REFERENCES public.clients ON DELETE CASCADE,
 employee_id bigint REFERENCES public.employees ON DELETE CASCADE,
 scope text NOT NULL, expires_at timestamptz NOT NULL,
 CHECK (num_nonnulls(client_id,employee_id)=1)
);
CREATE TABLE IF NOT EXISTS vas_app.login_limits (
 key_hash text PRIMARY KEY, failures integer NOT NULL CHECK(failures>0),expires_at timestamptz NOT NULL
);
-- В исходной схеме исторической цены нет. Зафиксировать тариф на дату подключения.
INSERT INTO vas_app.appointment_info(appointment_id,visit_key,position,booked_price,service_title,master_name)
 SELECT a.id,'a-'||a.id,1,ms.price,s.name,trim(concat_ws(' ',m.first_name,m.last_name))
 FROM public.appointments a JOIN public.master_services ms USING(master_id,service_id)
 JOIN public.services s ON s.id=a.service_id JOIN public.masters m ON m.id=a.master_id
 ON CONFLICT(appointment_id) DO NOTHING;
-- Привязка исходных оценок только при однозначном соответствии визиту.
WITH finished AS (
 SELECT client_id,master_id,min(id) AS aid FROM public.appointments
 WHERE status_id=3 GROUP BY client_id,master_id HAVING count(*)=1
), mr AS (
 SELECT client_id,master_id,min(id) AS rid FROM public.master_ratings GROUP BY client_id,master_id HAVING count(*)=1
), cr AS (
 SELECT client_id,master_id,min(id) AS cid FROM public.client_punctuality_ratings GROUP BY client_id,master_id HAVING count(*)=1
)
INSERT INTO vas_app.review_links(appointment_id,master_rating_id,client_rating_id)
 SELECT aid,rid,cid FROM finished LEFT JOIN mr USING(client_id,master_id) LEFT JOIN cr USING(client_id,master_id)
 WHERE rid IS NOT NULL OR cid IS NOT NULL ON CONFLICT DO NOTHING;
COMMIT;
