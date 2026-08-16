CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  pinned boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.announcements TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.announcements TO authenticated;
GRANT ALL ON public.announcements TO service_role;

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "announcements public read" ON public.announcements
  FOR SELECT TO anon, authenticated
  USING (is_published OR public.is_admin());

CREATE POLICY "admins manage announcements" ON public.announcements
  FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE TRIGGER announcements_updated BEFORE UPDATE ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE VIEW public.faculty_directory
WITH (security_invoker = false) AS
  SELECT t.id, p.full_name, t.department, t.designation, t.created_at
  FROM public.teachers t
  JOIN public.profiles p ON p.id = t.profile_id;

GRANT SELECT ON public.faculty_directory TO anon, authenticated;

INSERT INTO public.announcements (title, body, category, pinned) VALUES
  ('Autumn term enrolment is open', 'Enrolment for the autumn term closes on the last Friday of September. Sign in to the portal to request a place on any published section.', 'Admissions', true),
  ('Library extended hours during assessment weeks', 'The Northgate library will stay open until 23:00 on weekdays throughout the coursework and examination period.', 'Campus', false),
  ('New academic insight reports for students', 'Every student now receives a weekly academic summary with weak-area detection and study recommendations inside their dashboard.', 'Academic', false);