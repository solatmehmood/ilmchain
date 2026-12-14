-- Staff daily attendance register (School Admin & Executive Principal)
CREATE TABLE IF NOT EXISTS public.staff_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  campus_id uuid REFERENCES public.campuses(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attendance_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('P', 'A', 'L', 'Lv')),
  note text,
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, staff_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_staff_attendance_school_date
  ON public.staff_attendance (school_id, attendance_date);

CREATE INDEX IF NOT EXISTS idx_staff_attendance_campus_date
  ON public.staff_attendance (campus_id, attendance_date);

ALTER TABLE public.staff_attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "staff_attendance_select_school" ON public.staff_attendance;
CREATE POLICY "staff_attendance_select_school" ON public.staff_attendance
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.school_id = staff_attendance.school_id
        AND (p.role = 'group' OR (p.role = 'admin' AND p.campus_id = staff_attendance.campus_id))
    )
  );

DROP POLICY IF EXISTS "staff_attendance_write_school" ON public.staff_attendance;
CREATE POLICY "staff_attendance_write_school" ON public.staff_attendance
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.school_id = staff_attendance.school_id
        AND (p.role = 'group' OR (p.role = 'admin' AND p.campus_id = staff_attendance.campus_id))
    )
  );
