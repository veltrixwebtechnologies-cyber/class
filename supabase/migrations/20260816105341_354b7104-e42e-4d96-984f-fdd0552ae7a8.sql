
create schema if not exists private;
grant usage on schema private to authenticated, anon, service_role;

alter function public.is_admin() set schema private;
alter function public.has_role(uuid, app_role) set schema private;
alter function public.current_student_id() set schema private;
alter function public.current_teacher_id() set schema private;
alter function public.is_enrolled(uuid) set schema private;
alter function public.teaches_class(uuid) set schema private;
alter function public.teaches_assignment(uuid) set schema private;
alter function public.teaches_exam(uuid) set schema private;
alter function public.handle_new_user() set schema private;
alter function public.list_course_sections(uuid) set schema private;
alter function public.list_faculty() set schema private;
alter function public.list_popular_courses(integer) set schema private;

grant execute on function private.list_course_sections(uuid), private.list_faculty(), private.list_popular_courses(integer) to anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security invoker set search_path = private, public as $$
  select private.is_admin()
$$;
revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.list_faculty()
returns table (id uuid, full_name text, department text, designation text)
language sql stable security invoker set search_path = private, public as $$
  select * from private.list_faculty()
$$;
revoke execute on function public.list_faculty() from public;
grant execute on function public.list_faculty() to anon, authenticated;

create or replace function public.list_course_sections(_course_id uuid)
returns table (id uuid, term text, section text, schedule text, room text, department text, designation text, teacher_name text)
language sql stable security invoker set search_path = private, public as $$
  select * from private.list_course_sections(_course_id)
$$;
revoke execute on function public.list_course_sections(uuid) from public;
grant execute on function public.list_course_sections(uuid) to anon, authenticated;

create or replace function public.list_popular_courses(_limit integer)
returns table (id uuid, code text, title text, department text, level text, credits integer, learners bigint)
language sql stable security invoker set search_path = private, public as $$
  select * from private.list_popular_courses(_limit)
$$;
revoke execute on function public.list_popular_courses(integer) from public;
grant execute on function public.list_popular_courses(integer) to anon, authenticated;

revoke select on public.courses from anon;
grant select (id, code, title, description, department, level, credits, duration_weeks, seats, prerequisites, syllabus_url, is_published, created_at) on public.courses to anon;

update public.activity_log set action = 'update', entity = 'enrollment'
where action not in ('create','update','delete','view','export','login','logout','enrol','grade','attendance','role_change','insight_refresh')
   or entity not in ('course','class','enrollment','assignment','submission','attendance','examination','exam_result','student','teacher','profile','announcement','insight','report','session');

alter table public.activity_log
  add constraint activity_log_action_allowed
  check (action in ('create','update','delete','view','export','login','logout','enrol','grade','attendance','role_change','insight_refresh')),
  add constraint activity_log_entity_allowed
  check (entity in ('course','class','enrollment','assignment','submission','attendance','examination','exam_result','student','teacher','profile','announcement','insight','report','session')),
  add constraint activity_log_details_size check (pg_column_size(details) <= 4096);
