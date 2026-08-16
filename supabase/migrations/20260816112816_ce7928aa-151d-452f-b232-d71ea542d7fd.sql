CREATE OR REPLACE FUNCTION private.is_enrolled(_class_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'private', 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.class_id = _class_id AND e.student_id = private.current_student_id()
  );
$function$;