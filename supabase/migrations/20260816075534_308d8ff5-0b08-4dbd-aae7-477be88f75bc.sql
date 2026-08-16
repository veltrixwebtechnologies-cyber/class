
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.current_student_id() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.current_teacher_id() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.teaches_class(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.teaches_assignment(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.teaches_exam(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_enrolled(uuid) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_student_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_teacher_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.teaches_class(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.teaches_assignment(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.teaches_exam(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_enrolled(uuid) TO authenticated;
