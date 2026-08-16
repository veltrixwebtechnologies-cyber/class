import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AutosaveBadge } from "@/components/AutosaveBadge";
import { useAutosave } from "@/hooks/useAutosave";
import { AlertTriangle, Download, Printer, Sparkles } from "lucide-react";
import { downloadCsv } from "@/lib/csv";
import { LineTrendChart } from "@/components/dashboard/charts";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import {
  DashboardShell,
  EmptyState,
  StatCard,
  friendlyTab,
  friendlyTabsList,
} from "@/components/dashboard/DashboardShell";
import { StudentLottie, AttendanceLottie } from "@/components/common/StudentLottie";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { useServerFn } from "@tanstack/react-start";
import { generateStudentInsights, type InsightRecord } from "@/lib/insights.functions";
import { InsightPanel } from "@/components/dashboard/InsightPanel";
import { AttendanceCalendar } from "@/components/dashboard/AttendanceCalendar";

export const Route = createFileRoute("/_authenticated/student")({
  head: () => ({
    meta: [
      { title: "Student dashboard — Meridian Institute" },
      {
        name: "description",
        content:
          "Your courses, assignments, attendance, results and AI-assisted study guidance at Meridian Institute.",
      },
      { property: "og:title", content: "Student dashboard — Meridian Institute" },
      { property: "og:description", content: "Courses, assignments, attendance and results." },
    ],
  }),
  component: StudentDashboard,
});

function StudentDashboard() {
  const queryClient = useQueryClient();
  const { user, role, loading: authLoading } = useAuth();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const { data, isLoading, error } = useQuery({
    enabled: Boolean(user?.id && role === "student"),
    queryKey: ["student-dashboard", user?.id],
    queryFn: async () => {
      const { data: student, error: studentError } = await supabase
        .from("students")
        .select("id, roll_number, department, year, profile_id, profiles(full_name, email, phone)")
        .eq("profile_id", user?.id ?? "")
        .maybeSingle();

      if (studentError) throw studentError;
      if (!student) return null;

      const { data: enrollmentRows, error: enrollmentError } = await supabase
        .from("enrollments")
        .select(
          "id, status, class_id, classes(id, term, section, schedule, room, courses(code, title, credits))",
        )
        .eq("student_id", student.id);
      if (enrollmentError) throw enrollmentError;

      const classIds = (enrollmentRows ?? [])
        .filter((e) => e.status === "active" || e.status === "completed")
        .map((e) => e.class_id);

      const [assignments, submissions, attendance, results, insights] = await Promise.all([
        classIds.length
          ? supabase
              .from("assignments")
              .select(
                "id, title, description, due_date, max_marks, class_id, classes(courses(code, title))",
              )
              .in("class_id", classIds)
              .order("due_date", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from("assignment_submissions")
          .select("id, assignment_id, marks, feedback, submitted_at, graded_at, content")
          .eq("student_id", student.id),
        supabase
          .from("attendance")
          .select("id, date, status, class_id, classes(courses(code, title))")
          .eq("student_id", student.id)
          .order("date", { ascending: false }),
        supabase
          .from("exam_results")
          .select(
            "id, marks_obtained, grade, examinations(title, exam_date, max_marks, classes(courses(code, title)))",
          )
          .eq("student_id", student.id),
        supabase.from("student_insights").select("*").eq("student_id", student.id).maybeSingle(),
      ]);

      return {
        student,
        enrollments: enrollmentRows ?? [],
        assignments: assignments.data ?? [],
        submissions: submissions.data ?? [],
        attendance: attendance.data ?? [],
        results: results.data ?? [],
        insights: insights.data,
      };
    },
  });

  const submitMutation = useMutation({
    mutationFn: async ({ assignmentId, content }: { assignmentId: string; content: string }) => {
      const trimmed = content.trim();
      if (trimmed.length < 10) throw new Error("Your submission is too short");
      if (trimmed.length > 5000) throw new Error("Submissions are limited to 5000 characters");
      const { error } = await supabase.from("assignment_submissions").insert({
        assignment_id: assignmentId,
        student_id: data!.student.id,
        content: trimmed,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Submission received");
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Submission failed"),
  });

  const [insightNote, setInsightNote] = useState<string | null>(null);
  const runInsights = useServerFn(generateStudentInsights);
  const insightMutation = useMutation({
    mutationFn: () => runInsights({ data: {} }),
    onSuccess: (result) => {
      if (result.cached) {
        setInsightNote(
          `Showing the cached analysis — a new one can be generated after ${new Date(result.nextRefreshAt).toLocaleString()}.`,
        );
        toast.info("Showing your cached analysis");
      } else {
        setInsightNote(null);
        toast.success("Insights refreshed");
      }
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
    onError: () => toast.error("Insights could not be generated right now."),
  });

  const draftsAutosave = useAutosave({
    formKey: "student:submissions",
    value: drafts,
    onRestore: (draft) => setDrafts(draft),
    enabled: Object.keys(drafts).length > 0,
  });

  const [profileForm, setProfileForm] = useState<{ full_name: string; phone: string } | null>(null);
  const profile = profileForm ?? {
    full_name: data?.student.profiles?.full_name ?? "",
    phone: data?.student.profiles?.phone ?? "",
  };
  const profileAutosave = useAutosave({
    formKey: "student:profile",
    value: profileForm,
    onRestore: (draft) => {
      if (draft) setProfileForm(draft);
    },
    enabled: profileForm !== null,
  });
  const profileMutation = useMutation({
    mutationFn: async () => {
      const name = profile.full_name.trim();
      const phone = profile.phone.trim();
      if (name.length < 2) throw new Error("Please enter your full name");
      if (name.length > 120) throw new Error("Name is too long");
      if (phone && !/^[+0-9][0-9\s\-()]{5,19}$/.test(phone))
        throw new Error("Enter a valid phone number");
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ full_name: name, phone: phone || null })
        .eq("id", data!.student.profile_id);
      if (updateError) throw updateError;
    },
    onSuccess: () => {
      toast.success("Profile updated");
      setProfileForm(null);
      void profileAutosave.clear();
      queryClient.invalidateQueries({ queryKey: ["student-dashboard"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Could not save your profile"),
  });

  const resultsByCourse = useMemo(() => {
    const map = new Map<
      string,
      { code: string; title: string; rows: NonNullable<typeof data>["results"] }
    >();
    for (const r of data?.results ?? []) {
      const course = r.examinations?.classes?.courses;
      const code = course?.code ?? "—";
      const entry = map.get(code) ?? { code, title: course?.title ?? "Course", rows: [] };
      entry.rows.push(r);
      map.set(code, entry);
    }
    return Array.from(map.values()).map((c) => ({
      ...c,
      rows: [...c.rows].sort((a, b) =>
        (a.examinations?.exam_date ?? "").localeCompare(b.examinations?.exam_date ?? ""),
      ),
      average: Math.round(
        c.rows.reduce(
          (s, r) =>
            s +
            (r.examinations?.max_marks
              ? (Number(r.marks_obtained) / Number(r.examinations.max_marks)) * 100
              : 0),
          0,
        ) / (c.rows.length || 1),
      ),
    }));
  }, [data]);

  const attendanceBySubject = useMemo(() => {
    const map = new Map<string, { present: number; total: number }>();
    for (const row of data?.attendance ?? []) {
      const key = row.classes?.courses?.code ?? "—";
      const entry = map.get(key) ?? { present: 0, total: 0 };
      entry.total += 1;
      if (row.status !== "absent") entry.present += 1;
      map.set(key, entry);
    }
    return Array.from(map, ([code, v]) => ({
      code,
      percent: v.total ? Math.round((v.present / v.total) * 100) : 0,
      total: v.total,
    }));
  }, [data]);

  const overallAttendance = useMemo(() => {
    const rows = data?.attendance ?? [];
    if (!rows.length) return null;
    return Math.round((rows.filter((r) => r.status !== "absent").length / rows.length) * 100);
  }, [data]);

  const gradeTrend = useMemo(
    () =>
      (data?.results ?? [])
        .map((r) => ({
          label: r.examinations?.title ?? "Exam",
          date: r.examinations?.exam_date ?? "",
          percent: r.examinations?.max_marks
            ? Math.round((Number(r.marks_obtained) / Number(r.examinations.max_marks)) * 100)
            : 0,
        }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [data],
  );

  const gpa = useMemo(() => {
    if (!gradeTrend.length) return null;
    const avg = gradeTrend.reduce((s, r) => s + r.percent, 0) / gradeTrend.length;
    return Math.round((avg / 100) * 4 * 100) / 100;
  }, [gradeTrend]);

  const submissionByAssignment = useMemo(
    () => new Map((data?.submissions ?? []).map((s) => [s.assignment_id, s])),
    [data],
  );

  if (authLoading || (role === "student" && isLoading)) {
    return (
      <DashboardShell role="student" title="Your studies">
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-lg" />
          ))}
        </div>
      </DashboardShell>
    );
  }

  if (role !== "student") {
    return (
      <DashboardShell role="student" title="Your studies">
        <EmptyState
          title="Student access required"
          body="This account has a different role. Open the dashboard for your assigned role."
        />
      </DashboardShell>
    );
  }

  if (error || !data) {
    return (
      <DashboardShell role="student" title="Your studies">
        <div className="flex flex-col items-center">
          <StudentLottie className="h-56 w-56" />
          <EmptyState
            title="No student record found"
            body="Your account isn't linked to a student record yet. Contact administration to be enrolled."
          />
        </div>
      </DashboardShell>
    );
  }


  const activeCourses = data.enrollments.filter((e) => e.status === "active");
  const pending = data.assignments.filter((a) => !submissionByAssignment.has(a.id));
  const reportInsight = (data.insights as InsightRecord | null) ?? null;

  return (
    <DashboardShell
      role="student"
      title={`Welcome, ${data.student.profiles?.full_name || "student"}`}
      subtitle={`${data.student.roll_number} · ${data.student.department} · Year ${data.student.year}`}
      help={[
        "The four boxes below show your classes, attendance, work left to do and your grade average.",
        "Tap a button to see more: My homework is where you hand work in, My attendance shows the days you came.",
        "Helpful tips gives you friendly advice on what to study next.",
      ]}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="My courses" value={String(activeCourses.length)} />
        <StatCard
          label="Days I attended"
          value={overallAttendance === null ? "—" : `${overallAttendance}%`}
          hint={
            overallAttendance !== null && overallAttendance < 75
              ? "Try to come more often — aim for 75%"
              : "Across all classes"
          }
          tone={overallAttendance !== null && overallAttendance < 75 ? "danger" : "default"}
        />
        <StatCard label="Work to finish" value={String(pending.length)} hint="Not handed in yet" />
        <StatCard
          label="Grade average"
          value={gpa === null ? "—" : gpa.toFixed(2)}
          hint="Out of 4.0"
        />
      </div>

      <Tabs defaultValue="courses" className="mt-8">
        <TabsList className={friendlyTabsList}>
          <TabsTrigger value="courses" className={friendlyTab}>
            My courses
          </TabsTrigger>
          <TabsTrigger value="assignments" className={friendlyTab}>
            My homework
          </TabsTrigger>
          <TabsTrigger value="attendance" className={friendlyTab}>
            My attendance
          </TabsTrigger>
          <TabsTrigger value="results" className={friendlyTab}>
            My marks
          </TabsTrigger>
          <TabsTrigger value="insights" className={friendlyTab}>
            Helpful tips
          </TabsTrigger>
          <TabsTrigger value="report" className={friendlyTab}>
            My report card
          </TabsTrigger>
          <TabsTrigger value="profile" className={friendlyTab}>
            My details
          </TabsTrigger>
        </TabsList>

        <TabsContent value="courses" className="mt-6">
          {data.enrollments.length === 0 ? (
            <EmptyState
              title="Not enrolled yet"
              body="Once administration approves your enrolment, your sections will appear here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {data.enrollments.map((e) => (
                <div key={e.id} className="rounded-lg border border-border bg-card p-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-muted-foreground">
                      {e.classes?.courses?.code}
                    </span>
                    <Badge variant={e.status === "active" ? "default" : "secondary"}>
                      {e.status}
                    </Badge>
                  </div>
                  <h2 className="mt-2 font-display text-lg">{e.classes?.courses?.title}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {e.classes?.term} · Section {e.classes?.section}
                    <br />
                    {e.classes?.schedule} {e.classes?.room ? `· ${e.classes.room}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="assignments" className="mt-6 space-y-4">
          {data.assignments.length === 0 ? (
            <EmptyState title="No assignments" body="Your tutors haven't set any coursework yet." />
          ) : (
            data.assignments.map((a) => {
              const submission = submissionByAssignment.get(a.id);
              const due = new Date(a.due_date);
              const overdue = !submission && due.getTime() < Date.now();
              return (
                <div key={a.id} className="rounded-lg border border-border bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs text-muted-foreground">
                        {a.classes?.courses?.code}
                      </p>
                      <h3 className="mt-1 font-display text-lg">{a.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{a.description}</p>
                    </div>
                    <div className="text-right text-sm">
                      <p className={overdue ? "text-destructive" : "text-muted-foreground"}>
                        Due {due.toLocaleDateString()}
                      </p>
                      {submission?.graded_at ? (
                        <Badge className="mt-2">
                          {submission.marks}/{a.max_marks}
                        </Badge>
                      ) : submission ? (
                        <Badge variant="secondary" className="mt-2">
                          Submitted
                        </Badge>
                      ) : (
                        <Badge variant={overdue ? "destructive" : "outline"} className="mt-2">
                          {overdue ? "Overdue" : "Pending"}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {submission?.feedback && (
                    <p className="mt-4 rounded-md bg-muted p-3 text-sm">
                      <span className="font-medium">Feedback: </span>
                      {submission.feedback}
                    </p>
                  )}

                  {!submission && (
                    <div className="mt-4 space-y-2">
                      <Textarea
                        rows={3}
                        maxLength={5000}
                        placeholder="Write your submission…"
                        value={drafts[a.id] ?? ""}
                        onChange={(e) => setDrafts({ ...drafts, [a.id]: e.target.value })}
                      />
                      <div className="flex flex-wrap items-center gap-3">
                        <Button
                          size="sm"
                          disabled={submitMutation.isPending}
                          onClick={() =>
                            submitMutation.mutate({
                              assignmentId: a.id,
                              content: drafts[a.id] ?? "",
                            })
                          }
                        >
                          Submit work
                        </Button>
                        <AutosaveBadge
                          status={draftsAutosave.status}
                          savedAt={draftsAutosave.savedAt}
                          restored={draftsAutosave.restored}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="attendance" className="mt-6">
          <AttendanceLottie className="mb-4 h-20 w-full max-w-[349px]" />
          {data.attendance.length === 0 ? (
            <EmptyState
              title="No attendance recorded"
              body="Sessions will appear once tutors begin marking."
            />
          ) : (
            <div className="space-y-6">
              <AttendanceCalendar
                days={data.attendance.map((row) => ({
                  date: row.date,
                  status: row.status,
                  label: row.classes?.courses?.code ?? "Session",
                }))}
              />

              <div className="grid gap-4 md:grid-cols-2">
                {attendanceBySubject.map((row) => (
                  <div key={row.code} className="rounded-lg border border-border bg-card p-5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-mono">{row.code}</span>
                      <span className={row.percent < 75 ? "text-destructive" : ""}>
                        {row.percent}% of {row.total}
                      </span>
                    </div>
                    <Progress value={row.percent} className="mt-3" />
                    {row.percent < 75 && (
                      <p className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
                        <AlertTriangle className="h-3.5 w-3.5" /> Below the required 75%
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <div className="rounded-lg border border-border bg-card">
                <h3 className="border-b border-border px-5 py-3 text-sm font-medium">
                  Recent sessions
                </h3>
                <ul className="divide-y divide-border text-sm">
                  {data.attendance.slice(0, 20).map((row) => (
                    <li key={row.id} className="flex items-center justify-between px-5 py-3">
                      <span>
                        {new Date(row.date).toLocaleDateString()} · {row.classes?.courses?.code}
                      </span>
                      <Badge
                        variant={
                          row.status === "present"
                            ? "secondary"
                            : row.status === "late"
                              ? "outline"
                              : "destructive"
                        }
                      >
                        {row.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="results" className="mt-6">
          {data.results.length === 0 ? (
            <EmptyState
              title="No results yet"
              body="Examination marks appear here once released."
            />
          ) : (
            <div className="space-y-6">
              <div className="rounded-lg border border-border bg-card p-5">
                <h3 className="text-sm font-medium">Performance trend</h3>
                <div className="mt-4 h-56">
                  <LineTrendChart data={gradeTrend} xKey="label" lineKey="percent" />
                </div>
              </div>
              <div className="space-y-4">
                {resultsByCourse.map((course) => (
                  <div key={course.code} className="rounded-lg border border-border bg-card">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
                      <div>
                        <p className="font-mono text-xs text-muted-foreground">{course.code}</p>
                        <h4 className="font-display text-base">{course.title}</h4>
                      </div>
                      <Badge variant={course.average < 40 ? "destructive" : "secondary"}>
                        Average {course.average}%
                      </Badge>
                    </div>
                    <ul className="divide-y divide-border text-sm">
                      {course.rows.map((r) => {
                        const percent = r.examinations?.max_marks
                          ? Math.round(
                              (Number(r.marks_obtained) / Number(r.examinations.max_marks)) * 100,
                            )
                          : 0;
                        return (
                          <li
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                          >
                            <span>
                              {r.examinations?.title}
                              <span className="ml-2 text-xs text-muted-foreground">
                                {r.examinations?.exam_date
                                  ? new Date(r.examinations.exam_date).toLocaleDateString()
                                  : ""}
                              </span>
                            </span>
                            <span className="flex items-center gap-3">
                              <span className="font-medium">
                                {r.marks_obtained}/{r.examinations?.max_marks} · {percent}%
                              </span>
                              {r.grade && <Badge variant="outline">{r.grade}</Badge>}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="insights" className="mt-6 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <h3 className="font-display text-xl">Academic intelligence</h3>
          </div>
          <p className="text-xs text-muted-foreground">
            AI-generated from your own record — for guidance, not final evaluation.
          </p>
          <InsightPanel
            title="Your latest analysis"
            subtitle="Attendance, coursework and examination record"
            insight={(data.insights as InsightRecord | null) ?? null}
            pending={insightMutation.isPending}
            cachedNote={insightNote}
            actionLabel="Refresh insights"
            onGenerate={() => insightMutation.mutate()}
          />
        </TabsContent>

        <TabsContent value="report" className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div>
              <h3 className="font-display text-xl">Performance report &amp; summary</h3>
              <p className="text-xs text-muted-foreground">
                Academic summary, weak areas, risk analysis and recommendations.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="mr-1.5 h-4 w-4" /> Print / save PDF
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  downloadCsv(
                    `academic-report-${data.student.roll_number}.csv`,
                    resultsByCourse.flatMap((course) =>
                      course.rows.map((r) => ({
                        course: `${course.code} ${course.title}`,
                        exam: r.examinations?.title ?? "",
                        date: r.examinations?.exam_date ?? "",
                        marks: Number(r.marks_obtained),
                        max: Number(r.examinations?.max_marks ?? 0),
                        grade: r.grade ?? "",
                      })),
                    ),
                  )
                }
              >
                <Download className="mr-1.5 h-4 w-4" /> Download CSV
              </Button>
            </div>
          </div>

          <div className="mt-6 space-y-6 rounded-lg border border-border bg-card p-6">
            <header className="border-b border-border pb-4">
              <h4 className="font-display text-2xl">Academic performance summary</h4>
              <p className="mt-1 text-sm text-muted-foreground">
                {data.student.profiles?.full_name} · {data.student.roll_number} ·{" "}
                {data.student.department} · Year {data.student.year}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Generated {new Date().toLocaleString()}
              </p>
            </header>

            <div className="grid gap-4 sm:grid-cols-4">
              <StatCard label="Active courses" value={String(activeCourses.length)} />
              <StatCard
                label="Attendance"
                value={overallAttendance === null ? "—" : `${overallAttendance}%`}
              />
              <StatCard label="GPA (4.0)" value={gpa === null ? "—" : gpa.toFixed(2)} />
              <StatCard label="Pending work" value={String(pending.length)} />
            </div>

            <section>
              <h5 className="text-sm font-semibold">Course averages</h5>
              {resultsByCourse.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No examination marks recorded.</p>
              ) : (
                <ul className="mt-2 divide-y divide-border text-sm">
                  {resultsByCourse.map((course) => (
                    <li key={course.code} className="flex justify-between gap-3 py-2">
                      <span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {course.code}
                        </span>{" "}
                        {course.title}
                      </span>
                      <span className="font-medium">{course.average}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h5 className="text-sm font-semibold">Attendance by subject</h5>
              {attendanceBySubject.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No sessions recorded yet.</p>
              ) : (
                <ul className="mt-2 divide-y divide-border text-sm">
                  {attendanceBySubject.map((row) => (
                    <li key={row.code} className="flex justify-between gap-3 py-2">
                      <span className="font-mono text-xs text-muted-foreground">{row.code}</span>
                      <span
                        className={
                          row.percent < 75 ? "font-medium text-destructive" : "font-medium"
                        }
                      >
                        {row.percent}% of {row.total} sessions
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h5 className="text-sm font-semibold">Weak areas &amp; risk analysis</h5>
              {reportInsight ? (
                <div className="mt-2 space-y-3 text-sm">
                  <p className="text-muted-foreground">{reportInsight.trend_summary}</p>
                  <p>
                    <span className="font-medium">Risk level:</span> {reportInsight.risk_level}
                  </p>
                  {reportInsight.weak_subjects.length > 0 && (
                    <p>
                      <span className="font-medium">Weak subjects:</span>{" "}
                      {reportInsight.weak_subjects.join(", ")}
                    </p>
                  )}
                  {reportInsight.recommendations.length > 0 && (
                    <div>
                      <p className="font-medium">Recommendations</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                        {reportInsight.recommendations.map((rec, i) => (
                          <li key={i}>{rec}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  Generate an AI analysis in the insights tab to include weak areas and
                  recommendations in this report.
                </p>
              )}
            </section>
          </div>
        </TabsContent>

        <TabsContent value="profile" className="mt-6">
          <div className="grid gap-6 md:grid-cols-2">
            <form
              className="rounded-lg border border-border bg-card p-5"
              onSubmit={(e) => {
                e.preventDefault();
                profileMutation.mutate();
              }}
            >
              <h3 className="font-display text-lg">Your details</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Keep your contact information current so tutors and administration can reach you.
              </p>
              <div className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="full_name">Full name</Label>
                  <Input
                    id="full_name"
                    value={profile.full_name}
                    maxLength={120}
                    onChange={(e) => setProfileForm({ ...profile, full_name: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    inputMode="tel"
                    placeholder="+44 20 7946 0000"
                    value={profile.phone}
                    maxLength={20}
                    onChange={(e) => setProfileForm({ ...profile, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" value={data.student.profiles?.email ?? ""} disabled />
                  <p className="text-xs text-muted-foreground">
                    Your sign-in email cannot be changed here.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex items-center gap-2">
                <Button type="submit" disabled={profileMutation.isPending || !profileForm}>
                  Save changes
                </Button>
                {profileForm && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setProfileForm(null);
                      void profileAutosave.clear();
                    }}
                  >
                    Cancel
                  </Button>
                )}
                <AutosaveBadge
                  status={profileAutosave.status}
                  savedAt={profileAutosave.savedAt}
                  restored={profileAutosave.restored}
                  className="ml-auto"
                />
              </div>
            </form>

            <div className="rounded-lg border border-border bg-card p-5">
              <h3 className="font-display text-lg">Enrolment record</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Maintained by administration — contact the registry for corrections.
              </p>
              <dl className="mt-5 space-y-3 text-sm">
                {[
                  ["Roll number", data.student.roll_number],
                  ["Department", data.student.department],
                  ["Year", `Year ${data.student.year}`],
                  ["Active courses", String(activeCourses.length)],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between border-b border-border pb-2"
                  >
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </DashboardShell>
  );
}
