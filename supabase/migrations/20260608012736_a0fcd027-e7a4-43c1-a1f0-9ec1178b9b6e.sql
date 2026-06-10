ALTER TABLE public.attendance ADD COLUMN IF NOT EXISTS block integer NOT NULL DEFAULT 1 CHECK (block BETWEEN 1 AND 6);

-- Drop existing unique constraint on (student_id, date) if present
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.attendance'::regclass
      AND contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE public.attendance DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

ALTER TABLE public.attendance ADD CONSTRAINT attendance_student_date_block_key UNIQUE (student_id, date, block);