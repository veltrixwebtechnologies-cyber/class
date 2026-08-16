import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";

const url = process.env["SUPABASE_URL"]!;
const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"]!;

if (!url || !publishableKey || !serviceKey) {
  throw new Error("Backend credentials are not available to the test runner");
}

/** Service-role client: bypasses RLS, used only to build and tear down fixtures. */
export const admin: SupabaseClient = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const PASSWORD = "Rls-Test-Password-1!";

/** A signed-in client that talks to the API exactly like the app does, with RLS applied. */
export async function signInAs(email: string): Promise<SupabaseClient> {
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`Could not sign in ${email}: ${error.message}`);
  return client;
}

async function createUser(label: string, suffix: string) {
  const email = `rls-${label}-${suffix}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: `RLS ${label}` },
  });
  if (error || !data.user) throw new Error(`Could not create ${label}: ${error?.message}`);
  return { id: data.user.id, email };
}

async function setRole(userId: string, role: "admin" | "teacher") {
  await admin.from("user_roles").delete().eq("user_id", userId);
  await admin.from("students").delete().eq("profile_id", userId);
  const { error } = await admin.from("user_roles").insert({ user_id: userId, role });
  if (error) throw new Error(error.message);
}

async function insertOne<T extends Record<string, unknown>>(table: string, row: T) {
  const { data, error } = await admin.from(table).insert(row).select("id").single();
  if (error || !data) throw new Error(`${table}: ${error?.message}`);
  return data.id as string;
}

export type Fixture = Awaited<ReturnType<typeof seedFixture>>;

/**
 * Two independent classes with different teachers and one enrolled student each,
 * plus an administrator. Covers own vs other student, own vs other class, and full access.
 */
export async function seedFixture() {
  const suffix = randomUUID().slice(0, 8);

  const adminUser = await createUser("admin", suffix);
  const teacherAUser = await createUser("teacher-a", suffix);
  const teacherBUser = await createUser("teacher-b", suffix);
  const studentAUser = await createUser("student-a", suffix);
  const studentBUser = await createUser("student-b", suffix);

  await setRole(adminUser.id, "admin");
  await setRole(teacherAUser.id, "teacher");
  await setRole(teacherBUser.id, "teacher");

  const teacherA = await insertOne("teachers", {
    profile_id: teacherAUser.id,
    department: "RLS Test",
  });
  const teacherB = await insertOne("teachers", {
    profile_id: teacherBUser.id,
    department: "RLS Test",
  });

  const studentRow = async (profileId: string) => {
    const { data, error } = await admin
      .from("students")
      .select("id")
      .eq("profile_id", profileId)
      .single();
    if (error || !data) throw new Error(`student row missing: ${error?.message}`);
    return data.id as string;
  };
  const studentA = await studentRow(studentAUser.id);
  const studentB = await studentRow(studentBUser.id);

  const courseA = await insertOne("courses", {
    code: `RLSA-${suffix}`,
    title: "RLS Course A",
    department: "RLS Test",
    is_published: false,
  });
  const courseB = await insertOne("courses", {
    code: `RLSB-${suffix}`,
    title: "RLS Course B",
    department: "RLS Test",
    is_published: false,
  });

  const classA = await insertOne("classes", {
    course_id: courseA,
    teacher_id: teacherA,
    term: "RLS Term",
  });
  const classB = await insertOne("classes", {
    course_id: courseB,
    teacher_id: teacherB,
    term: "RLS Term",
  });

  await admin.from("enrollments").insert([
    { student_id: studentA, class_id: classA, status: "active" },
    { student_id: studentB, class_id: classB, status: "active" },
  ]);

  const due = new Date(Date.now() + 7 * 86400_000).toISOString();
  const assignmentA = await insertOne("assignments", {
    class_id: classA,
    title: "A1",
    due_date: due,
  });
  const assignmentB = await insertOne("assignments", {
    class_id: classB,
    title: "B1",
    due_date: due,
  });

  const submissionA = await insertOne("assignment_submissions", {
    assignment_id: assignmentA,
    student_id: studentA,
    content: "from student A",
  });
  const submissionB = await insertOne("assignment_submissions", {
    assignment_id: assignmentB,
    student_id: studentB,
    content: "from student B",
  });

  const today = new Date().toISOString().slice(0, 10);
  const examA = await insertOne("examinations", {
    class_id: classA,
    title: "Midterm A",
    exam_date: today,
  });
  const examB = await insertOne("examinations", {
    class_id: classB,
    title: "Midterm B",
    exam_date: today,
  });

  const resultA = await insertOne("exam_results", {
    exam_id: examA,
    student_id: studentA,
    marks_obtained: 71,
    grade: "B",
  });
  const resultB = await insertOne("exam_results", {
    exam_id: examB,
    student_id: studentB,
    marks_obtained: 88,
    grade: "A",
  });

  return {
    users: { adminUser, teacherAUser, teacherBUser, studentAUser, studentBUser },
    courses: [courseA, courseB],
    teacherA,
    teacherB,
    studentA,
    studentB,
    classA,
    classB,
    assignmentA,
    assignmentB,
    submissionA,
    submissionB,
    examA,
    examB,
    resultA,
    resultB,
  };
}

/** Remove every row the suite created, in dependency order. */
export async function tearDownFixture(f: Fixture) {
  await admin.from("exam_results").delete().in("id", [f.resultA, f.resultB]);
  await admin.from("examinations").delete().in("id", [f.examA, f.examB]);
  await admin
    .from("assignment_submissions")
    .delete()
    .in("assignment_id", [f.assignmentA, f.assignmentB]);
  await admin.from("assignments").delete().in("id", [f.assignmentA, f.assignmentB]);
  await admin.from("enrollments").delete().in("class_id", [f.classA, f.classB]);
  await admin.from("student_insights").delete().in("student_id", [f.studentA, f.studentB]);
  await admin.from("classes").delete().in("id", [f.classA, f.classB]);
  await admin.from("courses").delete().in("id", f.courses);
  await admin.from("teachers").delete().in("id", [f.teacherA, f.teacherB]);
  for (const user of Object.values(f.users)) {
    await admin.from("students").delete().eq("profile_id", user.id);
    await admin.from("user_roles").delete().eq("user_id", user.id);
    await admin.auth.admin.deleteUser(user.id);
  }
}
