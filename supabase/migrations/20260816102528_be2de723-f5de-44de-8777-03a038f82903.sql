DROP FUNCTION IF EXISTS public.list_course_sections(uuid);
CREATE FUNCTION public.list_course_sections(_course_id uuid)
RETURNS TABLE(id uuid, term text, section text, schedule text, room text, department text, designation text, teacher_name text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT c.id, c.term, c.section, c.schedule, c.room, t.department, t.designation, p.full_name
  FROM public.classes c
  JOIN public.courses co ON co.id = c.course_id AND co.is_published
  LEFT JOIN public.teachers t ON t.id = c.teacher_id
  LEFT JOIN public.profiles p ON p.id = t.profile_id
  WHERE c.course_id = _course_id
  ORDER BY c.section;
$$;
REVOKE ALL ON FUNCTION public.list_course_sections(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_course_sections(uuid) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.list_popular_courses(_limit integer DEFAULT 4)
RETURNS TABLE(id uuid, code text, title text, department text, level text, credits integer, learners bigint)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT co.id, co.code, co.title, co.department, co.level, co.credits,
         count(e.id) AS learners
  FROM public.courses co
  LEFT JOIN public.classes c ON c.course_id = co.id
  LEFT JOIN public.enrollments e ON e.class_id = c.id AND e.status IN ('active','completed')
  WHERE co.is_published
  GROUP BY co.id
  ORDER BY count(e.id) DESC, co.code
  LIMIT greatest(1, least(coalesce(_limit, 4), 12));
$$;
REVOKE ALL ON FUNCTION public.list_popular_courses(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_popular_courses(integer) TO anon, authenticated, service_role;