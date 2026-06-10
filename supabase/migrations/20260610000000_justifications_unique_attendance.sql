-- Prevent duplicate justifications for the same attendance record
ALTER TABLE public.justifications
  ADD CONSTRAINT justifications_attendance_id_key UNIQUE (attendance_id);
