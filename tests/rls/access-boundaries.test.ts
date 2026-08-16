import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin, seedFixture, signInAs, tearDownFixture, type Fixture } from "./helpers";

let f: Fixture;
let studentA: SupabaseClient;
let teacherA: SupabaseClient;
let adminClient: SupabaseClient;

beforeAll(async () => {
  f = await seedFixture();
  studentA = await signInAs(f.users.studentAUser.email);
  teacherA = await signInAs(f.users.teacherAUser.email);
  adminClient = await signInAs(f.users.adminUser.email);
}, 120_000);

afterAll(async () => {
  await tearDownFixture(f);
});

async function visibleIds(client: SupabaseClient, table: string, ids: string[]) {
  const { data, error } = await client.from(table).select("id").in("id", ids);
  expect(error).toBeNull();
  return (data ?? []).map((r) => r.id as string).sort();
}

describe("assignment submissions", () => {
  it("a student sees only their own submission", async () => {
    expect(
      await visibleIds(studentA, "assignment_submissions", [f.submissionA, f.submissionB]),
    ).toEqual([f.submissionA]);
  });

  it("a student cannot submit on behalf of another student", async () => {
    const { error } = await studentA.from("assignment_submissions").insert({
      assignment_id: f.assignmentB,
      student_id: f.studentB,
      content: "spoofed",
    });
    expect(error?.code).toBe("42501");
  });

  it("a student cannot award themselves marks", async () => {
    const { error } = await studentA.from("assignment_submissions").insert({
      assignment_id: f.assignmentA,
      student_id: f.studentA,
      content: "cheat",
      marks: 100,
    });
    expect(error?.code).toBe("42501");
  });

  it("a teacher sees submissions from their own class only", async () => {
    expect(
      await visibleIds(teacherA, "assignment_submissions", [f.submissionA, f.submissionB]),
    ).toEqual([f.submissionA]);
  });

  it("a teacher can grade their own class's submission", async () => {
    const { data, error } = await teacherA
      .from("assignment_submissions")
      .update({ marks: 80, feedback: "good", graded_at: new Date().toISOString() })
      .eq("id", f.submissionA)
      .select("id, marks");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    // reset so later assertions start from an ungraded submission
    await admin
      .from("assignment_submissions")
      .update({ marks: null, feedback: null, graded_at: null })
      .eq("id", f.submissionA);
  });

  it("a teacher cannot grade another class's submission", async () => {
    const { data, error } = await teacherA
      .from("assignment_submissions")
      .update({ marks: 10 })
      .eq("id", f.submissionB)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("a student cannot edit a submission once it is graded", async () => {
    await admin
      .from("assignment_submissions")
      .update({ marks: 60, graded_at: new Date().toISOString() })
      .eq("id", f.submissionA);

    const { data, error } = await studentA
      .from("assignment_submissions")
      .update({ content: "rewritten" })
      .eq("id", f.submissionA)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(0);

    await admin
      .from("assignment_submissions")
      .update({ marks: null, graded_at: null })
      .eq("id", f.submissionA);
  });

  it("an administrator sees every submission", async () => {
    expect(
      await visibleIds(adminClient, "assignment_submissions", [f.submissionA, f.submissionB]),
    ).toEqual([f.submissionA, f.submissionB].sort());
  });
});

describe("exam results", () => {
  it("a student sees only their own grades", async () => {
    expect(await visibleIds(studentA, "exam_results", [f.resultA, f.resultB])).toEqual([f.resultA]);
  });

  it("a student cannot change their own grade", async () => {
    const { data, error } = await studentA
      .from("exam_results")
      .update({ marks_obtained: 100 })
      .eq("id", f.resultA)
      .select("id");
    expect(error === null || error.code === "42501").toBe(true);
    expect(data ?? []).toHaveLength(0);
  });

  it("a student cannot record a grade", async () => {
    const { error } = await studentA
      .from("exam_results")
      .insert({ exam_id: f.examA, student_id: f.studentA, marks_obtained: 99 });
    expect(error?.code).toBe("42501");
  });

  it("a teacher sees and can amend grades for their own class only", async () => {
    expect(await visibleIds(teacherA, "exam_results", [f.resultA, f.resultB])).toEqual([f.resultA]);

    const own = await teacherA
      .from("exam_results")
      .update({ marks_obtained: 75, grade: "B+" })
      .eq("id", f.resultA)
      .select("id");
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);

    const other = await teacherA
      .from("exam_results")
      .update({ marks_obtained: 5 })
      .eq("id", f.resultB)
      .select("id");
    expect(other.error).toBeNull();
    expect(other.data).toHaveLength(0);
  });

  it("a teacher cannot record a grade in another teacher's exam", async () => {
    const { error } = await teacherA
      .from("exam_results")
      .insert({ exam_id: f.examB, student_id: f.studentB, marks_obtained: 50 });
    expect(error?.code).toBe("42501");
  });

  it("an administrator sees every grade", async () => {
    expect(await visibleIds(adminClient, "exam_results", [f.resultA, f.resultB])).toEqual(
      [f.resultA, f.resultB].sort(),
    );
  });
});

describe("surrounding records", () => {
  it("a student cannot read another student's record", async () => {
    expect(await visibleIds(studentA, "students", [f.studentA, f.studentB])).toEqual([f.studentA]);
  });

  it("a student sees assignments only for classes they are enrolled in", async () => {
    expect(await visibleIds(studentA, "assignments", [f.assignmentA, f.assignmentB])).toEqual([
      f.assignmentA,
    ]);
  });

  it("a student cannot read another student's cached insights", async () => {
    await admin
      .from("student_insights")
      .upsert(
        { student_id: f.studentB, trend_summary: "private", risk_level: "low" },
        { onConflict: "student_id" },
      );
    const { data, error } = await studentA
      .from("student_insights")
      .select("student_id")
      .eq("student_id", f.studentB);
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("an administrator sees both students", async () => {
    expect(await visibleIds(adminClient, "students", [f.studentA, f.studentB])).toEqual(
      [f.studentA, f.studentB].sort(),
    );
  });
});
