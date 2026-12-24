-- A dated exception, not a change to the weekly schedule. Minutes use the branch's Moscow day.
CREATE TABLE IF NOT EXISTS vas_app.master_overtime (
  master_id bigint NOT NULL REFERENCES public.masters(id) ON DELETE CASCADE,
  work_day date NOT NULL,
  start_min smallint NOT NULL CHECK (start_min >= 0),
  end_min smallint NOT NULL CHECK (end_min <= 1440),
  PRIMARY KEY (master_id, work_day),
  CHECK (end_min - start_min BETWEEN 15 AND 120 AND (end_min - start_min) % 15 = 0)
);
CREATE INDEX IF NOT EXISTS master_overtime_day ON vas_app.master_overtime(work_day);
