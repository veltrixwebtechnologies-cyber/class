-- 1. Restrict direct table reads
DROP POLICY IF EXISTS "teachers readable" ON public.teachers;
CREATE POLICY "teachers readable to signed-in users"
  ON public.teachers FOR SELECT TO authenticated USING (true);
REVOKE SELECT ON public.teachers FROM anon;

DROP POLICY IF EXISTS "classes public read" ON public.classes;
CREATE POLICY "classes readable to signed-in users"
  ON public.classes FOR SELECT TO authenticated USING (true);
REVOKE SELECT ON public.classes FROM anon;

-- 2. Safe public section listing for published courses
CREATE OR REPLACE FUNCTION public.list_course_sections(_course_id uuid)
RETURNS TABLE(id uuid, term text, section text, schedule text, room text, department text, designation text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.term, c.section, c.schedule, c.room, t.department, t.designation
  FROM public.classes c
  JOIN public.courses co ON co.id = c.course_id AND co.is_published
  LEFT JOIN public.teachers t ON t.id = c.teacher_id
  WHERE c.course_id = _course_id
  ORDER BY c.section;
$$;
REVOKE ALL ON FUNCTION public.list_course_sections(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_course_sections(uuid) TO anon, authenticated;

-- 3. Lock down SECURITY DEFINER helpers to the roles that actually need them
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.current_student_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_student_id() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.current_teacher_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_teacher_id() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_enrolled(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_enrolled(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.teaches_class(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.teaches_class(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.teaches_assignment(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.teaches_assignment(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.teaches_exam(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.teaches_exam(uuid) TO authenticated, service_role;

-- has_role / is_admin are referenced by policies that also apply to anon (courses, announcements)
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.list_faculty() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_faculty() TO anon, authenticated, service_role;