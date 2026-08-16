import type { SupabaseClient } from "@supabase/supabase-js";

export type InsightPayload = {
  weak_subjects: { subject: string; reason: string }[];
  risk_level: "low" | "medium" | "high";
  risk_factors: string[];
  recommendations: string[];
  trend_summary: string;
};

export type StudentAggregate = {
  roll_number: string;
  department: string;
  year: number;
  attendance: { subject: string; percent: number; sessions: number }[];
  overall_attendance: number | null;
  assignments: {
    subject: string;
    title: string;
    percent: number | null;
    submitted_late: boolean;
    submitted: boolean;
  }[];
  exams: { subject: string; title: string; date: string; percent: number }[];
};

/** Pull everything the analysis is allowed to reason about, straight from the record. */
export async function aggregateStudentData(
  client: SupabaseClient,
  studentId: string,
): Promise<StudentAggregate | null> {
  const { data: student } = await client
    .from("students")
    .select("id, roll_number, department, year")
    .eq("id", studentId)
    .maybeSingle();
  if (!student) return null;

  const [attendanceRes, submissionsRes, assignmentsRes, resultsRes] = await Promise.all([
    client
      .from("attendance")
      .select("status, class_id, classes(courses(code))")
      .eq("student_id", studentId),
    client
      .from("assignment_submissions")
      .select("assignment_id, marks, submitted_at")
      .eq("student_id", studentId),
    client.from("assignments").select("id, title, due_date, max_marks, classes(courses(code))"),
    client
      .from("exam_results")
      .select("marks_obtained, examinations(title, exam_date, max_marks, classes(courses(code)))")
      .eq("student_id", studentId),
  ]);

  const attendanceRows = attendanceRes.data ?? [];
  const byCourse = new Map<string, { present: number; total: number }>();
  for (const row of attendanceRows) {
    const code =
      (row as never as { classes?: { courses?: { code?: string } } }).classes?.courses?.code ??
      "General";
    const entry = byCourse.get(code) ?? { present: 0, total: 0 };
    entry.total += 1;
    if (row.status !== "absent") entry.present += 1;
    byCourse.set(code, entry);
  }

  const submissions = new Map(
    (submissionsRes.data ?? []).map((s) => [s.assignment_id as string, s]),
  );

  const assignments = (assignmentsRes.data ?? []).map((a) => {
    const sub = submissions.get(a.id as string);
    const max = Number(a.max_marks) || 0;
    return {
      subject:
        (a as never as { classes?: { courses?: { code?: string } } }).classes?.courses?.code ??
        "General",
      title: a.title as string,
      percent:
        sub && sub.marks !== null && max > 0 ? Math.round((Number(sub.marks) / max) * 100) : null,
      submitted: !!sub,
      submitted_late:
        !!sub && new Date(sub.submitted_at as string) > new Date(a.due_date as string),
    };
  });

  const exams = (resultsRes.data ?? []).map((r) => {
    const exam = (
      r as never as {
        examinations?: {
          title?: string;
          exam_date?: string;
          max_marks?: number;
          classes?: { courses?: { code?: string } };
        };
      }
    ).examinations;
    const max = Number(exam?.max_marks) || 0;
    return {
      subject: exam?.classes?.courses?.code ?? "General",
      title: exam?.title ?? "Examination",
      date: exam?.exam_date ?? "",
      percent: max > 0 ? Math.round((Number(r.marks_obtained) / max) * 100) : 0,
    };
  });

  const totals = attendanceRows.length;
  return {
    roll_number: student.roll_number as string,
    department: student.department as string,
    year: student.year as number,
    attendance: Array.from(byCourse, ([subject, v]) => ({
      subject,
      percent: v.total ? Math.round((v.present / v.total) * 100) : 0,
      sessions: v.total,
    })),
    overall_attendance: totals
      ? Math.round((attendanceRows.filter((r) => r.status !== "absent").length / totals) * 100)
      : null,
    assignments,
    exams,
  };
}

const SYSTEM_PROMPT = `You are an academic advisor analysing a single student's recorded data at a college.
Rules:
- Use ONLY the data provided. Never invent subjects, marks, events or personal circumstances.
- If data is sparse, say so plainly and keep the risk level low unless the record shows otherwise.
- Attendance below 75% is a risk factor. Declining exam percentages across dates are a risk factor. Repeated late or missing submissions are a risk factor.
- Recommendations must be concrete study or behaviour actions the student can take.
Respond with JSON only.`;

export async function requestInsight(aggregate: StudentAggregate): Promise<InsightPayload> {
  const apiKey = process.env["GEMINI_API_KEY"];
  if (!apiKey) throw new Error("AI gateway is not configured — set GEMINI_API_KEY");

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Student record (JSON):\n${JSON.stringify(aggregate)}\n\nReturn JSON with keys: weak_subjects (array of {subject, reason}), risk_level ("low"|"medium"|"high"), risk_factors (array of short strings), recommendations (array of 3-5 strings), trend_summary (one plain-language paragraph, max 90 words).`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            required: [
              "weak_subjects",
              "risk_level",
              "risk_factors",
              "recommendations",
              "trend_summary",
            ],
            properties: {
              weak_subjects: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  required: ["subject", "reason"],
                  properties: {
                    subject: { type: "STRING" },
                    reason: { type: "STRING" },
                  },
                },
              },
              risk_level: { type: "STRING", enum: ["low", "medium", "high"] },
              risk_factors: { type: "ARRAY", items: { type: "STRING" } },
              recommendations: { type: "ARRAY", items: { type: "STRING" } },
              trend_summary: { type: "STRING" },
            },
          },
        },
      }),
    },
  );

  if (!response.ok) {
    throw new Error(`Gemini API error ${response.status}`);
  }
  const json = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const content = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error("Empty AI response");
  return JSON.parse(content) as InsightPayload;
}
