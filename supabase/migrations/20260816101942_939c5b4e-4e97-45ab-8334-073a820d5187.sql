-- classes
DROP POLICY IF EXISTS "classes readable to signed-in users" ON public.classes;
CREATE POLICY "classes read scope" ON public.classes
FOR SELECT TO authenticated
USING (public.is_enrolled(id) OR public.teaches_class(id) OR public.is_admin());

-- teachers
DROP POLICY IF EXISTS "teachers readable to signed-in users" ON public.teachers;
CREATE POLICY "teachers read scope" ON public.teachers
FOR SELECT TO authenticated
USING (profile_id = auth.uid() OR public.is_admin());

-- activity_log validation
CREATE OR REPLACE FUNCTION public.validate_activity_log()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.user_id := auth.uid();
  IF NEW.user_id IS NULL THEN
    RAISE EXCEPTION 'activity_log requires an authenticated user';
  END IF;
  IF NEW.action NOT IN ('create','update','delete','view','export','login','logout','enrol','grade','attendance','role_change','insight_refresh') THEN
    RAISE EXCEPTION 'invalid activity action: %', NEW.action;
  END IF;
  IF NEW.entity NOT IN ('course','class','enrollment','assignment','submission','attendance','examination','exam_result','student','teacher','profile','announcement','insight','report','session') THEN
    RAISE EXCEPTION 'invalid activity entity: %', NEW.entity;
  END IF;
  IF length(NEW.action) > 40 OR length(NEW.entity) > 40 THEN
    RAISE EXCEPTION 'activity_log values too long';
  END IF;
  IF pg_column_size(NEW.details) > 4096 THEN
    RAISE EXCEPTION 'activity_log details too large';
  END IF;
  NEW.created_at := now();
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS activity_log_validate ON public.activity_log;
CREATE TRIGGER activity_log_validate
BEFORE INSERT ON public.activity_log
FOR EACH ROW EXECUTE FUNCTION public.validate_activity_log();

REVOKE ALL ON FUNCTION public.validate_activity_log() FROM PUBLIC, anon, authenticated;

-- limit anon surface on definer helpers: split public-read policies so anon never calls is_admin()
DROP POLICY IF EXISTS "courses public read" ON public.courses;
CREATE POLICY "courses anon read published" ON public.courses
FOR SELECT TO anon USING (is_published);
CREATE POLICY "courses auth read" ON public.courses
FOR SELECT TO authenticated USING (is_published OR public.is_admin());

DROP POLICY IF EXISTS "announcements public read" ON public.announcements;
CREATE POLICY "announcements anon read published" ON public.announcements
FOR SELECT TO anon USING (is_published);
CREATE POLICY "announcements auth read" ON public.announcements
FOR SELECT TO authenticated USING (is_published OR public.is_admin());

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;