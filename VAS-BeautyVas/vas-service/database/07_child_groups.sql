-- Один родитель и от одного до четырёх детей. Существующие группы не переписываются.
-- Общий CHECK member_count BETWEEN 2 AND 5 из миграции 05 остаётся без изменений.
BEGIN;
DO $migration$
DECLARE old_check name;
BEGIN
  -- Ищем ровно исходное выражение из 05 даже при переименованном ограничении.
  FOR old_check IN
    SELECT conname FROM pg_constraint
     WHERE conrelid='vas_app.booking_groups'::regclass AND contype='c'
       AND translate(pg_get_expr(conbin,conrelid),' ()','') =
           'mode<>''child''::textORmember_count=2ANDtogether'
  LOOP
    EXECUTE format('ALTER TABLE vas_app.booking_groups DROP CONSTRAINT %I',old_check);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid='vas_app.booking_groups'::regclass
      AND conname='booking_groups_child_together'
  ) THEN
    ALTER TABLE vas_app.booking_groups ADD CONSTRAINT booking_groups_child_together
      CHECK (mode <> 'child' OR together);
  END IF;
END;
$migration$;
COMMIT;
