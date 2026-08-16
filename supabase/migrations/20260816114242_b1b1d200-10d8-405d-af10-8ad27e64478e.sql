CREATE OR REPLACE FUNCTION private.teaches_assignment(_assignment_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = private, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.assignments a
    WHERE a.id = _assignment_id
      AND private.teaches_class(a.class_id)
  );
$$;

CREATE OR REPLACE FUNCTION private.teaches_exam(_exam_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = private, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.examinations e
    WHERE e.id = _exam_id
      AND private.teaches_class(e.class_id)
  );
$$;

DROP POLICY IF EXISTS "enrollments read scope" ON public.enrollments;
CREATE POLICY "enrollments read scope" ON public.enrollments
FOR SELECT TO authenticated
USING (
  student_id = private.current_student_id()
  OR private.teaches_class(class_id)
  OR private.is_admin()
);

DROP POLICY IF EXISTS "students request enrollment" ON public.enrollments;
CREATE POLICY "students request enrollment" ON public.enrollments
FOR INSERT TO authenticated
WITH CHECK (student_id = private.current_student_id() AND status = 'pending');

DROP POLICY IF EXISTS "assignments read scope" ON public.assignments;
CREATE POLICY "assignments read scope" ON public.assignments
FOR SELECT TO authenticated
USING (
  private.is_enrolled(class_id)
  OR private.teaches_class(class_id)
  OR private.is_admin()
);

DROP POLICY IF EXISTS "teachers manage assignments" ON public.assignments;
CREATE POLICY "teachers manage assignments" ON public.assignments
FOR ALL TO authenticated
USING (private.teaches_class(class_id) OR private.is_admin())
WITH CHECK (private.teaches_class(class_id) OR private.is_admin());

DROP POLICY IF EXISTS "submissions read scope" ON public.assignment_submissions;
CREATE POLICY "submissions read scope" ON public.assignment_submissions
FOR SELECT TO authenticated
USING (
  student_id = private.current_student_id()
  OR private.teaches_assignment(assignment_id)
  OR private.is_admin()
);

DROP POLICY IF EXISTS "students submit" ON public.assignment_submissions;
CREATE POLICY "students submit" ON public.assignment_submissions
FOR INSERT TO authenticated
WITH CHECK (student_id = private.current_student_id() AND marks IS NULL);

DROP POLICY IF EXISTS "students update own ungraded" ON public.assignment_submissions;
CREATE POLICY "students update own ungraded" ON public.assignment_submissions
FOR UPDATE TO authenticated
USING (student_id = private.current_student_id() AND graded_at IS NULL)
WITH CHECK (student_id = private.current_student_id());

DROP POLICY IF EXISTS "teachers grade" ON public.assignment_submissions;
CREATE POLICY "teachers grade" ON public.assignment_submissions
FOR UPDATE TO authenticated
USING (private.teaches_assignment(assignment_id) OR private.is_admin())
WITH CHECK (private.teaches_assignment(assignment_id) OR private.is_admin());

DROP POLICY IF EXISTS "attendance read scope" ON public.attendance;
CREATE POLICY "attendance read scope" ON public.attendance
FOR SELECT TO authenticated
USING (
  student_id = private.current_student_id()
  OR private.teaches_class(class_id)
  OR private.is_admin()
);

DROP POLICY IF EXISTS "teachers mark attendance" ON public.attendance;
CREATE POLICY "teachers mark attendance" ON public.attendance
FOR ALL TO authenticated
USING (private.teaches_class(class_id) OR private.is_admin())
WITH CHECK (private.teaches_class(class_id) OR private.is_admin());

DROP POLICY IF EXISTS "exams read scope" ON public.examinations;
CREATE POLICY "exams read scope" ON public.examinations
FOR SELECT TO authenticated
USING (
  private.is_enrolled(class_id)
  OR private.teaches_class(class_id)
  OR private.is_admin()
);

DROP POLICY IF EXISTS "teachers manage exams" ON public.examinations;
CREATE POLICY "teachers manage exams" ON public.examinations
FOR ALL TO authenticated
USING (private.teaches_class(class_id) OR private.is_admin())
WITH CHECK (private.teaches_class(class_id) OR private.is_admin());

DROP POLICY IF EXISTS "results read scope" ON public.exam_results;
CREATE POLICY "results read scope" ON public.exam_results
FOR SELECT TO authenticated
USING (
  student_id = private.current_student_id()
  OR private.teaches_exam(exam_id)
  OR private.is_admin()
);

DROP POLICY IF EXISTS "teachers manage results" ON public.exam_results;
CREATE POLICY "teachers manage results" ON public.exam_results
FOR ALL TO authenticated
USING (private.teaches_exam(exam_id) OR private.is_admin())
WITH CHECK (private.teaches_exam(exam_id) OR private.is_admin());

DROP POLICY IF EXISTS "insights read scope" ON public.student_insights;
CREATE POLICY "insights read scope" ON public.student_insights
FOR SELECT TO authenticated
USING (
  student_id = private.current_student_id()
  OR private.has_role(auth.uid(), 'teacher'::public.app_role)
  OR private.is_admin()
);