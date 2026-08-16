
-- ENUMS
CREATE TYPE public.app_role AS ENUM ('student','teacher','admin');
CREATE TYPE public.attendance_status AS ENUM ('present','absent','late');
CREATE TYPE public.enrollment_status AS ENUM ('pending','active','rejected','completed');
CREATE TYPE public.risk_level AS ENUM ('low','medium','high');

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- PROFILES
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- USER ROLES
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin');
$$;

-- TEACHERS / STUDENTS
CREATE TABLE public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  department TEXT NOT NULL DEFAULT 'General',
  designation TEXT NOT NULL DEFAULT 'Lecturer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teachers TO authenticated;
GRANT SELECT ON public.teachers TO anon;
GRANT ALL ON public.teachers TO service_role;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  roll_number TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL DEFAULT 'General',
  year INT NOT NULL DEFAULT 1 CHECK (year BETWEEN 1 AND 6),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated;
GRANT ALL ON public.students TO service_role;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.current_student_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.students WHERE profile_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_teacher_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.teachers WHERE profile_id = auth.uid();
$$;

-- COURSES / CLASSES
CREATE TABLE public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'Undergraduate',
  credits INT NOT NULL DEFAULT 3,
  duration_weeks INT NOT NULL DEFAULT 16,
  seats INT NOT NULL DEFAULT 40,
  prerequisites TEXT NOT NULL DEFAULT 'None',
  syllabus_url TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.courses TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.courses TO authenticated;
GRANT ALL ON public.courses TO service_role;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER courses_updated BEFORE UPDATE ON public.courses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  teacher_id UUID REFERENCES public.teachers(id) ON DELETE SET NULL,
  term TEXT NOT NULL,
  section TEXT NOT NULL DEFAULT 'A',
  schedule TEXT NOT NULL DEFAULT '',
  room TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_classes_course ON public.classes(course_id);
CREATE INDEX idx_classes_teacher ON public.classes(teacher_id);
GRANT SELECT ON public.classes TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.classes TO authenticated;
GRANT ALL ON public.classes TO service_role;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.teaches_class(_class_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.classes c
    JOIN public.teachers t ON t.id = c.teacher_id
    WHERE c.id = _class_id AND t.profile_id = auth.uid()
  );
$$;

CREATE TABLE public.enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  status public.enrollment_status NOT NULL DEFAULT 'pending',
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, class_id)
);
CREATE INDEX idx_enrollments_class ON public.enrollments(class_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.enrollments TO authenticated;
GRANT ALL ON public.enrollments TO service_role;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_enrolled(_class_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.class_id = _class_id AND e.student_id = public.current_student_id()
  );
$$;

-- ASSIGNMENTS
CREATE TABLE public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  due_date TIMESTAMPTZ NOT NULL,
  max_marks NUMERIC(6,2) NOT NULL DEFAULT 100,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_assignments_class ON public.assignments(class_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT ALL ON public.assignments TO service_role;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.assignment_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  content TEXT,
  file_url TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  marks NUMERIC(6,2),
  feedback TEXT,
  graded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  graded_at TIMESTAMPTZ,
  UNIQUE (assignment_id, student_id)
);
CREATE INDEX idx_submissions_student ON public.assignment_submissions(student_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_submissions TO authenticated;
GRANT ALL ON public.assignment_submissions TO service_role;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.teaches_assignment(_assignment_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.assignments a WHERE a.id = _assignment_id AND public.teaches_class(a.class_id)
  );
$$;

-- ATTENDANCE
CREATE TABLE public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  status public.attendance_status NOT NULL DEFAULT 'present',
  marked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (class_id, student_id, date)
);
CREATE INDEX idx_attendance_student ON public.attendance(student_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance TO authenticated;
GRANT ALL ON public.attendance TO service_role;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

-- EXAMS
CREATE TABLE public.examinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  exam_date DATE NOT NULL,
  max_marks NUMERIC(6,2) NOT NULL DEFAULT 100,
  weightage NUMERIC(5,2) NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_exams_class ON public.examinations(class_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.examinations TO authenticated;
GRANT ALL ON public.examinations TO service_role;
ALTER TABLE public.examinations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.exam_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.examinations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  marks_obtained NUMERIC(6,2) NOT NULL,
  grade TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (exam_id, student_id)
);
CREATE INDEX idx_results_student ON public.exam_results(student_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_results TO authenticated;
GRANT ALL ON public.exam_results TO service_role;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.teaches_exam(_exam_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.examinations e WHERE e.id = _exam_id AND public.teaches_class(e.class_id));
$$;

-- INSIGHTS / CONTACT / AUDIT
CREATE TABLE public.student_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL UNIQUE REFERENCES public.students(id) ON DELETE CASCADE,
  weak_subjects JSONB NOT NULL DEFAULT '[]'::jsonb,
  risk_level public.risk_level NOT NULL DEFAULT 'low',
  risk_factors JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  trend_summary TEXT NOT NULL DEFAULT '',
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.student_insights TO authenticated;
GRANT ALL ON public.student_insights TO service_role;
ALTER TABLE public.student_insights ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.contact_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.contact_submissions TO authenticated;
GRANT ALL ON public.contact_submissions TO service_role;
ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_activity_created ON public.activity_log(created_at DESC);
GRANT SELECT, INSERT ON public.activity_log TO authenticated;
GRANT ALL ON public.activity_log TO service_role;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

-- POLICIES
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin() OR public.has_role(auth.uid(),'teacher'));
CREATE POLICY "own profile write" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin()) WITH CHECK (id = auth.uid() OR public.is_admin());
CREATE POLICY "own profile insert" ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = auth.uid());

CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());
CREATE POLICY "admins manage roles" ON public.user_roles FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "teachers readable" ON public.teachers FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admins manage teachers" ON public.teachers FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "students read scope" ON public.students FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_admin() OR public.has_role(auth.uid(),'teacher'));
CREATE POLICY "admins manage students" ON public.students FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "courses public read" ON public.courses FOR SELECT TO anon, authenticated USING (is_published OR public.is_admin());
CREATE POLICY "admins manage courses" ON public.courses FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "classes public read" ON public.classes FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "admins manage classes" ON public.classes FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "enrollments read scope" ON public.enrollments FOR SELECT TO authenticated
  USING (student_id = public.current_student_id() OR public.teaches_class(class_id) OR public.is_admin());
CREATE POLICY "students request enrollment" ON public.enrollments FOR INSERT TO authenticated
  WITH CHECK (student_id = public.current_student_id() AND status = 'pending');
CREATE POLICY "admins manage enrollments" ON public.enrollments FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "assignments read scope" ON public.assignments FOR SELECT TO authenticated
  USING (public.is_enrolled(class_id) OR public.teaches_class(class_id) OR public.is_admin());
CREATE POLICY "teachers manage assignments" ON public.assignments FOR ALL TO authenticated
  USING (public.teaches_class(class_id) OR public.is_admin())
  WITH CHECK (public.teaches_class(class_id) OR public.is_admin());

CREATE POLICY "submissions read scope" ON public.assignment_submissions FOR SELECT TO authenticated
  USING (student_id = public.current_student_id() OR public.teaches_assignment(assignment_id) OR public.is_admin());
CREATE POLICY "students submit" ON public.assignment_submissions FOR INSERT TO authenticated
  WITH CHECK (student_id = public.current_student_id() AND marks IS NULL);
CREATE POLICY "students update own ungraded" ON public.assignment_submissions FOR UPDATE TO authenticated
  USING (student_id = public.current_student_id() AND graded_at IS NULL)
  WITH CHECK (student_id = public.current_student_id());
CREATE POLICY "teachers grade" ON public.assignment_submissions FOR UPDATE TO authenticated
  USING (public.teaches_assignment(assignment_id) OR public.is_admin())
  WITH CHECK (public.teaches_assignment(assignment_id) OR public.is_admin());
CREATE POLICY "admins manage submissions" ON public.assignment_submissions FOR DELETE TO authenticated USING (public.is_admin());

CREATE POLICY "attendance read scope" ON public.attendance FOR SELECT TO authenticated
  USING (student_id = public.current_student_id() OR public.teaches_class(class_id) OR public.is_admin());
CREATE POLICY "teachers mark attendance" ON public.attendance FOR ALL TO authenticated
  USING (public.teaches_class(class_id) OR public.is_admin())
  WITH CHECK (public.teaches_class(class_id) OR public.is_admin());

CREATE POLICY "exams read scope" ON public.examinations FOR SELECT TO authenticated
  USING (public.is_enrolled(class_id) OR public.teaches_class(class_id) OR public.is_admin());
CREATE POLICY "teachers manage exams" ON public.examinations FOR ALL TO authenticated
  USING (public.teaches_class(class_id) OR public.is_admin())
  WITH CHECK (public.teaches_class(class_id) OR public.is_admin());

CREATE POLICY "results read scope" ON public.exam_results FOR SELECT TO authenticated
  USING (student_id = public.current_student_id() OR public.teaches_exam(exam_id) OR public.is_admin());
CREATE POLICY "teachers manage results" ON public.exam_results FOR ALL TO authenticated
  USING (public.teaches_exam(exam_id) OR public.is_admin())
  WITH CHECK (public.teaches_exam(exam_id) OR public.is_admin());

CREATE POLICY "insights read scope" ON public.student_insights FOR SELECT TO authenticated
  USING (student_id = public.current_student_id() OR public.has_role(auth.uid(),'teacher') OR public.is_admin());

CREATE POLICY "admins read contact" ON public.contact_submissions FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "admins update contact" ON public.contact_submissions FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "admins read activity" ON public.activity_log FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "users write activity" ON public.activity_log FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());

-- NEW USER TRIGGER
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name',''), NEW.email)
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'student')
  ON CONFLICT DO NOTHING;
  INSERT INTO public.students (profile_id, roll_number, department)
  VALUES (NEW.id, 'STU-' || upper(substr(replace(NEW.id::text,'-',''),1,8)), 'General')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- SEED CATALOG
INSERT INTO public.courses (code,title,description,department,level,credits,duration_weeks,seats,prerequisites) VALUES
('CS101','Foundations of Computer Science','Algorithmic thinking, data representation, and problem decomposition with hands-on labs in Python.','Computer Science','Undergraduate',4,16,60,'None'),
('CS241','Data Structures & Algorithms','Arrays, trees, graphs, complexity analysis and algorithm design strategies applied to real problems.','Computer Science','Undergraduate',4,16,45,'CS101'),
('CS330','Applied Machine Learning','Supervised and unsupervised learning, model evaluation, and responsible deployment of ML systems.','Computer Science','Undergraduate',3,14,35,'CS241, MA210'),
('MA210','Linear Algebra & Statistics','Vector spaces, matrices, probability distributions and inference for data-driven disciplines.','Mathematics','Undergraduate',4,16,55,'None'),
('BU120','Principles of Management','Organisational behaviour, strategy and operations fundamentals through case-based learning.','Business Studies','Undergraduate',3,12,70,'None'),
('EN150','Academic Writing & Communication','Argument construction, research literacy and professional communication across formats.','Humanities','Undergraduate',2,12,80,'None'),
('PH205','Modern Physics','Relativity, quantum foundations and their experimental basis with laboratory sessions.','Physics','Undergraduate',4,16,40,'MA210'),
('CS520','Distributed Systems','Consistency models, fault tolerance and the architecture of large-scale networked systems.','Computer Science','Postgraduate',4,16,25,'CS241');

INSERT INTO public.classes (course_id, term, section, schedule, room)
SELECT id, 'Autumn 2026', 'A',
  CASE WHEN credits >= 4 THEN 'Mon & Wed, 09:00 - 10:30' ELSE 'Tue & Thu, 11:00 - 12:00' END,
  'Block ' || substr(code,1,2) || '-' || (100 + (random()*80)::int)::text
FROM public.courses;
