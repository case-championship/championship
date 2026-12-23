-- Public booking banner: per-branch overrides, with a database-owned default.
-- Existing addresses, phones, hours and brand logos stay in the original public tables.
BEGIN;
CREATE TABLE IF NOT EXISTS vas_app.branch_display (
 branch_id bigint PRIMARY KEY REFERENCES public.branches(id) ON DELETE CASCADE,
 banner_url text DEFAULT '/atelier.webp'
);
CREATE OR REPLACE FUNCTION vas_app.initialize_branch_display()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO vas_app.branch_display(branch_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
 RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER vas_initialize_branch_display
 AFTER INSERT ON public.branches FOR EACH ROW EXECUTE FUNCTION vas_app.initialize_branch_display();
INSERT INTO vas_app.branch_display(branch_id) SELECT id FROM public.branches ON CONFLICT DO NOTHING;
COMMIT;
