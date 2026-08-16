CREATE OR REPLACE FUNCTION public.set_user_role(_user_id uuid, _role public.app_role)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = private, public
AS $$
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change roles' USING ERRCODE = '42501';
  END IF;

  IF _user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own administrator role' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Another administrator role cannot be changed here' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _user_id) THEN
    RAISE EXCEPTION 'Account profile not found' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.user_roles
  WHERE user_id = _user_id AND role IN ('student', 'teacher');

  INSERT INTO public.user_roles (user_id, role)
  VALUES (_user_id, _role)
  ON CONFLICT (user_id, role) DO NOTHING;

  IF _role = 'teacher' THEN
    INSERT INTO public.teachers (profile_id, department, designation)
    SELECT _user_id, COALESCE(s.department, 'General'), 'Lecturer'
    FROM public.profiles p
    LEFT JOIN public.students s ON s.profile_id = p.id
    WHERE p.id = _user_id
    ON CONFLICT (profile_id) DO NOTHING;
  ELSIF _role = 'student' THEN
    INSERT INTO public.students (profile_id, roll_number, department)
    SELECT _user_id,
      'STU-' || upper(substr(replace(_user_id::text, '-', ''), 1, 8)),
      COALESCE(t.department, 'General')
    FROM public.profiles p
    LEFT JOIN public.teachers t ON t.profile_id = p.id
    WHERE p.id = _user_id
    ON CONFLICT (profile_id) DO NOTHING;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_user_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_user_role(uuid, public.app_role) TO authenticated, service_role;

DELETE FROM public.user_roles ur
USING public.user_roles elevated
WHERE ur.user_id = elevated.user_id
  AND elevated.role = 'admin'
  AND ur.role IN ('student', 'teacher');

DELETE FROM public.user_roles ur
USING public.user_roles faculty
WHERE ur.user_id = faculty.user_id
  AND faculty.role = 'teacher'
  AND ur.role = 'student';