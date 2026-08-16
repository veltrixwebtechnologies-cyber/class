DROP VIEW IF EXISTS public.faculty_directory;

CREATE OR REPLACE FUNCTION public.list_faculty()
RETURNS TABLE (id uuid, full_name text, department text, designation text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, p.full_name, t.department, t.designation
  FROM public.teachers t
  JOIN public.profiles p ON p.id = t.profile_id
  ORDER BY p.full_name;
$$;

REVOKE ALL ON FUNCTION public.list_faculty() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_faculty() TO anon, authenticated, service_role;