import { createFileRoute } from "@tanstack/react-router";
import { AttendanceLottie } from "@/components/common/StudentLottie";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AutosaveBadge } from "@/components/AutosaveBadge";
import { useAutosave } from "@/hooks/useAutosave";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ChartExplorer } from "@/components/dashboard/ChartExplorer";

import {
  DashboardShell,
  EmptyState,
  StatCard,
  friendlyTab,
  friendlyTabsList,
} from "@/components/dashboard/DashboardShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DateField } from "@/components/ui/date-field";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useServerFn } from "@tanstack/react-start";
import { generateStudentInsights, type InsightRecord } from "@/lib/insights.functions";
import { InsightPanel } from "@/components/dashboard/InsightPanel";

export const Route = createFileRoute("/_authenticated/teacher")({
  head: () => ({
    meta: [
      { title: "Faculty dashboard — Meridian Institute" },
      {
        name: "description",
        content:
          "Manage your class rosters, attendance, coursework grading and examinations at Meridian Institute.",
      },
      { property: "og:title", content: "Faculty dashboard — Meridian Institute" },
      { property: "og:description", content: "Rosters, attendance, grading and examinations." },
    ],
  }),
  component: TeacherDashboard,
});

type AttendanceStatus = "present" | "absent" | "late";

function letterGrade(pct: number) {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  if (pct >= 50) return "D";
  return "F";
}

function TeacherDashboard() {
  const queryClient = useQueryClient();
  const { user, role, loading: authLoading } = useAuth();
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [assignmentForm, setAssignmentForm] = useState({
    title: "",
    description: "",
    dueDate: "",
    maxMarks: "100",
  });
  const [grades, setGrades] = useState<Record<string, { marks: string; feedback: string }>>({});
  const [insightNotes, setInsightNotes] = useState<Record<string, string>>({});
  const [examForm, setExamForm] = useState({
    title: "",
    examDate: "",
    maxMarks: "100",
    weightage: "100",
  });
  const [selectedExam, setSelectedExam] = useState<string>("");
  const [examMarks, setExamMarks] = useState<Record<string, string>>({});

  const assignmentAutosave = useAutosave({
    formKey: "teacher:assignment",
    value: assignmentForm,
    onRestore: (draft) => setAssignmentForm(draft),
    enabled: Boolean(
      assignmentForm.title || assignmentForm.description || assignmentForm.dueDate,
    ),
  });
  const examAutosave = useAutosave({
    formKey: "teacher:exam",
    value: examForm,
    onRestore: (draft) => setExamForm(draft),
    enabled: Boolean(examForm.title || examForm.examDate),
  });
  const gradesAutosave = useAutosave({
    formKey: "teacher:grades",
    value: grades,
    onRestore: (draft) => setGrades(draft),
    enabled: Object.keys(grades).length > 0,
  });
  const examMarksAutosave = useAutosave({
    formKey: `teacher:exam-marks:${selectedExam || "none"}`,
    value: examMarks,
    onRestore: (draft) => setExamMarks(draft),
    enabled: Boolean(selectedExam) && Object.keys(examMarks).length > 0,
  });

  const runInsights = useServerFn(generateStudentInsights);
  const teacherInsight = useMutation({
    mutationFn: ({ studentId }: { studentId: string }) => runInsights({ data: { studentId } }),
    onSuccess: (result, variables) => {
      setInsightNotes((prev) => ({
        ...prev,
        [variables.studentId]: result.cached
          ? `Cached — a new analysis can be generated after ${new Date(result.nextRefreshAt).toLocaleString()}.`
          : "",
      }));
      toast[result.cached ? "info" : "success"](
        result.cached ? "Showing the cached analysis" : "Analysis updated",
      );
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
    },
    onError: () => toast.error("Analysis could not be generated right now."),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["teacher-dashboard", user?.id],
    enabled: Boolean(user?.id && role === "teacher"),
    queryFn: async () => {
      const { data: teacher } = await supabase
        .from("teachers")
        .select("id, department, designation, profiles(full_name)")
        .eq("profile_id", user?.id ?? "")
        .maybeSingle();
      if (!teacher) return null;

      const { data: classes } = await supabase
        .from("classes")
        .select("id, term, section, schedule, room, courses(code, title)")
        .eq("teacher_id", teacher.id);

      const classIds = (classes ?? []).map((c) => c.id);
      if (classIds.length === 0) {
        return {
          teacher,
          classes: [],
          roster: [],
          assignments: [],
          submissions: [],
          insights: [],
          exams: [],
          examResults: [],
        };
      }

      const [rosterRes, assignmentsRes, insightsRes, examsRes] = await Promise.all([
        supabase
          .from("enrollments")
          .select("id, class_id, status, students(id, roll_number, profiles(full_name))")
          .in("class_id", classIds)
          .eq("status", "active"),
        supabase
          .from("assignments")
          .select("id, class_id, title, due_date, max_marks")
          .in("class_id", classIds)
          .order("due_date", { ascending: false }),
        supabase.from("student_insights").select("*"),
        supabase
          .from("examinations")
          .select("id, class_id, title, exam_date, max_marks, weightage")
          .in("class_id", classIds)
          .order("exam_date", { ascending: false }),
      ]);

      const assignmentIds = (assignmentsRes.data ?? []).map((a) => a.id);
      const submissionsRes = assignmentIds.length
        ? await supabase
            .from("assignment_submissions")
            .select(
              "id, assignment_id, student_id, content, marks, feedback, submitted_at, graded_at, students(roll_number, profiles(full_name))",
            )
            .in("assignment_id", assignmentIds)
        : { data: [] };

      const examIds = (examsRes.data ?? []).map((e) => e.id);
      const examResultsRes = examIds.length
        ? await supabase
            .from("exam_results")
            .select("id, exam_id, student_id, marks_obtained, grade")
            .in("exam_id", examIds)
        : { data: [] };

      return {
        teacher,
        classes: classes ?? [],
        roster: rosterRes.data ?? [],
        assignments: assignmentsRes.data ?? [],
        submissions: submissionsRes.data ?? [],
        insights: insightsRes.data ?? [],
        exams: examsRes.data ?? [],
        examResults: examResultsRes.data ?? [],
      };
    },
  });

  const activeClassId = selectedClass || data?.classes[0]?.id || "";
  const roster = useMemo(
    () => (data?.roster ?? []).filter((r) => r.class_id === activeClassId),
    [data, activeClassId],
  );

  // Already-saved attendance for the chosen class + date, so re-opening a day
  // shows what was recorded instead of defaulting everyone to present.
  const savedAttendance = useQuery({
    queryKey: ["teacher-attendance", activeClassId, sessionDate],
    enabled: Boolean(activeClassId && sessionDate),
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("attendance")
        .select("student_id, status")
        .eq("class_id", activeClassId)
        .eq("date", sessionDate);
      if (error) throw error;
      return rows ?? [];
    },
  });

  const savedMarks = useMemo(() => {
    const map: Record<string, AttendanceStatus> = {};
    for (const row of savedAttendance.data ?? []) {
      map[row.student_id] = row.status as AttendanceStatus;
    }
    return map;
  }, [savedAttendance.data]);

  const markFor = (studentId: string): AttendanceStatus =>
    marks[studentId] ?? savedMarks[studentId] ?? "present";

  const setAll = (status: AttendanceStatus) => {
    const next: Record<string, AttendanceStatus> = { ...marks };
    for (const r of roster) if (r.students) next[r.students.id] = status;
    setMarks(next);
  };

  // ---- Datasets for the advanced charts tab ----
  const classLabel = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of data?.classes ?? []) {
      map.set(c.id, `${c.courses?.code ?? "—"} ${c.section}`);
    }
    return map;
  }, [data]);

  const examTrend = useMemo(() => {
    const byExam = new Map<string, number[]>();
    for (const r of data?.examResults ?? []) {
      const exam = (data?.exams ?? []).find((e) => e.id === r.exam_id);
      const max = Number(exam?.max_marks) || 0;
      if (!max) continue;
      const list = byExam.get(r.exam_id) ?? [];
      list.push((Number(r.marks_obtained) / max) * 100);
      byExam.set(r.exam_id, list);
    }
    return (data?.exams ?? [])
      .slice()
      .reverse()
      .filter((e) => byExam.has(e.id))
      .map((e) => {
        const list = byExam.get(e.id)!;
        return {
          exam: e.title,
          average: Math.round(list.reduce((a, b) => a + b, 0) / list.length),
          best: Math.round(Math.max(...list)),
          lowest: Math.round(Math.min(...list)),
        };
      });
  }, [data]);

  const classPerformance = useMemo(() => {
    const rows = new Map<
      string,
      { klass: string; students: number; examAverage: number; homeworkAverage: number }
    >();
    for (const c of data?.classes ?? []) {
      rows.set(c.id, {
        klass: classLabel.get(c.id) ?? "—",
        students: (data?.roster ?? []).filter((r) => r.class_id === c.id).length,
        examAverage: 0,
        homeworkAverage: 0,
      });
    }
    const examTotals = new Map<string, number[]>();
    for (const r of data?.examResults ?? []) {
      const exam = (data?.exams ?? []).find((e) => e.id === r.exam_id);
      const max = Number(exam?.max_marks) || 0;
      if (!exam || !max) continue;
      const list = examTotals.get(exam.class_id) ?? [];
      list.push((Number(r.marks_obtained) / max) * 100);
      examTotals.set(exam.class_id, list);
    }
    const homeworkTotals = new Map<string, number[]>();
    for (const s of data?.submissions ?? []) {
      if (s.marks === null || s.marks === undefined) continue;
      const a = (data?.assignments ?? []).find((x) => x.id === s.assignment_id);
      const max = Number(a?.max_marks) || 0;
      if (!a || !max) continue;
      const list = homeworkTotals.get(a.class_id) ?? [];
      list.push((Number(s.marks) / max) * 100);
      homeworkTotals.set(a.class_id, list);
    }
    for (const [classId, row] of rows) {
      const ex = examTotals.get(classId) ?? [];
      const hw = homeworkTotals.get(classId) ?? [];
      row.examAverage = ex.length ? Math.round(ex.reduce((a, b) => a + b, 0) / ex.length) : 0;
      row.homeworkAverage = hw.length ? Math.round(hw.reduce((a, b) => a + b, 0) / hw.length) : 0;
    }
    return Array.from(rows.values());
  }, [data, classLabel]);

  const homeworkStatus = useMemo(
    () =>
      (data?.assignments ?? []).map((a) => {
        const subs = (data?.submissions ?? []).filter((s) => s.assignment_id === a.id);
        const enrolled = (data?.roster ?? []).filter((r) => r.class_id === a.class_id).length;
        const graded = subs.filter((s) => s.graded_at).length;
        return {
          title: a.title.length > 18 ? `${a.title.slice(0, 18)}…` : a.title,
          graded,
          waiting: subs.length - graded,
          missing: Math.max(0, enrolled - subs.length),
        };
      }),
    [data],
  );

  const gradeMix = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of data?.examResults ?? []) {
      const g = r.grade ?? "—";
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    return Array.from(counts, ([grade, students]) => ({ grade, students })).sort((a, b) =>
      a.grade.localeCompare(b.grade),
    );
  }, [data]);

  const saveAttendance = useMutation({
    mutationFn: async () => {
      if (!activeClassId) throw new Error("Choose a class first");
      const rows = roster.map((r) => ({
        class_id: activeClassId,
        student_id: r.students!.id,
        date: sessionDate,
        status: markFor(r.students!.id),
      }));
      if (!rows.length) throw new Error("This class has no enrolled students");
      const { error } = await supabase
        .from("attendance")
        .upsert(rows, { onConflict: "class_id,student_id,date" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Attendance saved");
      setMarks({});
      queryClient.invalidateQueries({ queryKey: ["teacher-attendance"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save attendance"),
  });

  const createAssignment = useMutation({
    mutationFn: async () => {
      if (!activeClassId) throw new Error("Choose a class first");
      const title = assignmentForm.title.trim();
      if (title.length < 3) throw new Error("Give the assignment a title");
      if (!assignmentForm.dueDate) throw new Error("Set a due date");
      const max = Number(assignmentForm.maxMarks);
      if (!Number.isFinite(max) || max <= 0 || max > 1000) throw new Error("Invalid maximum marks");
      const { error } = await supabase.from("assignments").insert({
        class_id: activeClassId,
        title,
        description: assignmentForm.description.trim().slice(0, 2000),
        due_date: new Date(assignmentForm.dueDate).toISOString(),
        max_marks: max,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Assignment published");
      setAssignmentForm({ title: "", description: "", dueDate: "", maxMarks: "100" });
      void assignmentAutosave.clear();
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not create assignment"),
  });

  const gradeSubmission = useMutation({
    mutationFn: async ({ id, max }: { id: string; max: number }) => {
      const entry = grades[id];
      const value = Number(entry?.marks);
      if (!Number.isFinite(value) || value < 0 || value > max)
        throw new Error(`Marks must be between 0 and ${max}`);
      const { error } = await supabase
        .from("assignment_submissions")
        .update({
          marks: value,
          feedback: (entry?.feedback ?? "").trim().slice(0, 1000),
          graded_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Grade recorded");
      void gradesAutosave.clear();
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not record grade"),
  });

  const createExam = useMutation({
    mutationFn: async () => {
      if (!activeClassId) throw new Error("Choose a class first");
      const title = examForm.title.trim();
      if (title.length < 3) throw new Error("Give the examination a title");
      if (!examForm.examDate) throw new Error("Set an examination date");
      const max = Number(examForm.maxMarks);
      const weight = Number(examForm.weightage);
      if (!Number.isFinite(max) || max <= 0 || max > 1000) throw new Error("Invalid maximum marks");
      if (!Number.isFinite(weight) || weight <= 0 || weight > 100)
        throw new Error("Weightage must be 1–100");
      const { error } = await supabase.from("examinations").insert({
        class_id: activeClassId,
        title,
        exam_date: examForm.examDate,
        max_marks: max,
        weightage: weight,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Examination scheduled");
      setExamForm({ title: "", examDate: "", maxMarks: "100", weightage: "100" });
      void examAutosave.clear();
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not schedule examination"),
  });

  const saveExamMarks = useMutation({
    mutationFn: async ({ examId, max }: { examId: string; max: number }) => {
      const rows = Object.entries(examMarks)
        .filter(([, v]) => v.trim() !== "")
        .map(([studentId, v]) => {
          const value = Number(v);
          if (!Number.isFinite(value) || value < 0 || value > max)
            throw new Error(`Marks must be between 0 and ${max}`);
          return {
            exam_id: examId,
            student_id: studentId,
            marks_obtained: value,
            grade: letterGrade((value / max) * 100),
          };
        });
      if (!rows.length) throw new Error("Enter at least one mark");
      const { error } = await supabase
        .from("exam_results")
        .upsert(rows, { onConflict: "exam_id,student_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Examination marks saved");
      queryClient.invalidateQueries({ queryKey: ["teacher-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save marks"),
  });

  if (authLoading || (role === "teacher" && isLoading)) {
    return (
      <DashboardShell role="teacher" title="Your classes">
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-lg" />
          ))}
        </div>
      </DashboardShell>
    );
  }

  if (role !== "teacher") {
    return (
      <DashboardShell role="teacher" title="Your classes">
        <EmptyState
          title="Faculty access required"
          body="This account has a different role. Open the dashboard for your assigned role."
        />
      </DashboardShell>
    );
  }

  if (!data) {
    return (
      <DashboardShell role="teacher" title="Your classes">
        <EmptyState
          title="No faculty record"
          body="Your account isn't linked to a faculty record. Contact administration."
        />
      </DashboardShell>
    );
  }

  const atRisk = data.insights.filter((i) => i.risk_level !== "low");
  const ungraded = data.submissions.filter((s) => !s.graded_at);

  const insightsByStudent = new Map<string, InsightRecord>(
    data.insights.map((i) => [i.student_id, i as unknown as InsightRecord]),
  );
  const insightStudents = Array.from(
    new Map(
      (data.roster ?? [])
        .filter((r) => r.students)
        .map((r) => [
          r.students!.id,
          {
            id: r.students!.id,
            name: r.students!.profiles?.full_name || "Student",
            roll: r.students!.roll_number,
          },
        ]),
    ).values(),
  ).sort((a, b) => a.roll.localeCompare(b.roll));

  const classExams = (data.exams ?? []).filter((e) => e.class_id === activeClassId);
  const activeExamId =
    selectedExam && classExams.some((e) => e.id === selectedExam)
      ? selectedExam
      : (classExams[0]?.id ?? "");
  const activeExam = classExams.find((e) => e.id === activeExamId) ?? null;
  const resultByStudent = new Map(
    (data.examResults ?? [])
      .filter((r) => r.exam_id === activeExamId)
      .map((r) => [r.student_id, r]),
  );

  return (
    <DashboardShell
      role="teacher"
      title={`Welcome, ${data.teacher.profiles?.full_name || "colleague"}`}
      subtitle={`${data.teacher.designation} · ${data.teacher.department}`}
      help={[
        "First pick the class you are working with in the box below.",
        "Then choose what you want to do: My students, Mark attendance, Homework, Give marks or Exams.",
        "Smart tips shows which students may need extra help.",
      ]}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="My classes" value={String(data.classes.length)} />
        <StatCard
          label="My students"
          value={String(data.roster.length)}
          hint="Currently enrolled"
        />
        <StatCard
          label="Work to mark"
          value={String(ungraded.length)}
          tone={ungraded.length ? "warning" : "default"}
          hint="Homework waiting for a grade"
        />
        <StatCard
          label="Need help"
          value={String(atRisk.length)}
          tone={atRisk.length ? "danger" : "default"}
          hint="Students falling behind"
        />
      </div>

      {data.classes.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No classes yet"
            body="An administrator has not added you to a class yet. Please check back later."
          />
        </div>
      ) : (
        <>
          <div className="mt-8 max-w-sm">
            <Label className="text-base">Step 1 — Choose your class</Label>
            <Select value={activeClassId} onValueChange={setSelectedClass}>
              <SelectTrigger className="mt-1.5 h-12 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.courses?.code} · {c.term} {c.section}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="mt-6 text-sm font-medium text-muted-foreground">
            Step 2 — Pick what you want to do
          </p>
          <Tabs defaultValue="roster" className="mt-2">
            <TabsList className={friendlyTabsList}>
              <TabsTrigger value="roster" className={friendlyTab}>
                My students
              </TabsTrigger>
              <TabsTrigger value="attendance" className={friendlyTab}>
                Mark attendance
              </TabsTrigger>
              <TabsTrigger value="assignments" className={friendlyTab}>
                Homework
              </TabsTrigger>
              <TabsTrigger value="grading" className={friendlyTab}>
                Give marks
              </TabsTrigger>
              <TabsTrigger value="exams" className={friendlyTab}>
                Exams
              </TabsTrigger>
              <TabsTrigger value="insights" className={friendlyTab}>
                Smart tips
              </TabsTrigger>
              <TabsTrigger value="charts" className={friendlyTab}>
                Charts
              </TabsTrigger>
            </TabsList>

            <TabsContent value="roster" className="mt-6">
              {roster.length === 0 ? (
                <EmptyState title="Empty roster" body="No active enrolments in this class yet." />
              ) : (
                <div className="rounded-lg border border-border bg-card">
                  <ul className="divide-y divide-border text-sm">
                    {roster.map((r) => (
                      <li key={r.id} className="flex items-center justify-between px-5 py-3">
                        <span>{r.students?.profiles?.full_name || "Unnamed student"}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {r.students?.roll_number}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </TabsContent>

            <TabsContent value="attendance" className="mt-6">
              <AttendanceLottie className="mb-4 h-20 w-full max-w-[349px]" />
              {roster.length === 0 ? (
                <EmptyState title="Nothing to mark" body="Add students to this class first." />
              ) : (
                <div className="rounded-lg border border-border bg-card p-5">
                  <p className="text-sm text-muted-foreground">
                    Pick the day, tap <strong>Present</strong>, <strong>Late</strong> or{" "}
                    <strong>Absent</strong> for each student, then press Save. Everyone starts as
                    Present, so you only need to change the students who were late or away.
                  </p>
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <div className="max-w-xs grow">
                      <Label htmlFor="session-date">Session date</Label>
                      <DateField
                        id="session-date"
                        value={sessionDate}
                        onChange={setSessionDate}
                        className="mt-1.5"
                      />
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setAll("present")}>
                      Mark everyone present
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setAll("absent")}>
                      Mark everyone absent
                    </Button>
                  </div>

                  {savedAttendance.data && savedAttendance.data.length > 0 && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Attendance was already saved for this day — the buttons below show what you
                      recorded. Change anything and save again to update it.
                    </p>
                  )}

                  <ul className="mt-5 divide-y divide-border">
                    {roster.map((r) => {
                      const sid = r.students!.id;
                      const current = markFor(sid);
                      return (
                        <li
                          key={sid}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <span className="text-sm">
                            {r.students?.profiles?.full_name}{" "}
                            <span className="font-mono text-xs text-muted-foreground">
                              {r.students?.roll_number}
                            </span>
                          </span>
                          <div className="flex gap-1.5">
                            {(["present", "late", "absent"] as AttendanceStatus[]).map((s) => (
                              <Button
                                key={s}
                                size="sm"
                                variant={
                                  current === s
                                    ? s === "absent"
                                      ? "destructive"
                                      : "default"
                                    : "outline"
                                }
                                onClick={() => setMarks({ ...marks, [sid]: s })}
                                className="capitalize"
                              >
                                {s}
                              </Button>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <Button
                    className="mt-5"
                    disabled={saveAttendance.isPending}
                    onClick={() => saveAttendance.mutate()}
                  >
                    {saveAttendance.isPending ? "Saving…" : "Save attendance"}
                  </Button>
                </div>
              )}
            </TabsContent>

            <TabsContent value="assignments" className="mt-6 space-y-6">
              <div className="rounded-lg border border-border bg-card p-5">
                <h3 className="font-display text-lg">New assignment</h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="a-title">Title</Label>
                    <Input
                      id="a-title"
                      value={assignmentForm.title}
                      maxLength={150}
                      onChange={(e) =>
                        setAssignmentForm({ ...assignmentForm, title: e.target.value })
                      }
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="a-due">Due date</Label>
                    <DateField
                      id="a-due"
                      value={assignmentForm.dueDate}
                      onChange={(dueDate) => setAssignmentForm({ ...assignmentForm, dueDate })}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="a-max">Maximum marks</Label>
                    <Input
                      id="a-max"
                      type="number"
                      min={1}
                      max={1000}
                      value={assignmentForm.maxMarks}
                      onChange={(e) =>
                        setAssignmentForm({ ...assignmentForm, maxMarks: e.target.value })
                      }
                      className="mt-1.5"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="a-desc">Brief</Label>
                    <Textarea
                      id="a-desc"
                      rows={3}
                      maxLength={2000}
                      value={assignmentForm.description}
                      onChange={(e) =>
                        setAssignmentForm({ ...assignmentForm, description: e.target.value })
                      }
                      className="mt-1.5"
                    />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button
                    disabled={createAssignment.isPending}
                    onClick={() => createAssignment.mutate()}
                  >
                    Publish assignment
                  </Button>
                  <AutosaveBadge
                    status={assignmentAutosave.status}
                    savedAt={assignmentAutosave.savedAt}
                    restored={assignmentAutosave.restored}
                  />
                </div>
              </div>

              {data.assignments.filter((a) => a.class_id === activeClassId).length === 0 ? (
                <EmptyState
                  title="No assignments yet"
                  body="Published coursework will appear here."
                />
              ) : (
                <div className="rounded-lg border border-border bg-card">
                  <ul className="divide-y divide-border text-sm">
                    {data.assignments
                      .filter((a) => a.class_id === activeClassId)
                      .map((a) => (
                        <li key={a.id} className="flex items-center justify-between px-5 py-3">
                          <span>{a.title}</span>
                          <span className="text-muted-foreground">
                            Due {new Date(a.due_date).toLocaleDateString()} · {a.max_marks} marks
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              )}
            </TabsContent>

            <TabsContent value="grading" className="mt-6 space-y-4">
              {ungraded.length === 0 ? (
                <EmptyState
                  title="Nothing awaiting grading"
                  body="All submitted work has been marked."
                />
              ) : (
                ungraded.map((s) => {
                  const assignment = data.assignments.find((a) => a.id === s.assignment_id);
                  const max = Number(assignment?.max_marks ?? 100);
                  return (
                    <div key={s.id} className="rounded-lg border border-border bg-card p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-medium">{assignment?.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {s.students?.profiles?.full_name} · {s.students?.roll_number} ·
                            submitted {new Date(s.submitted_at).toLocaleDateString()}
                          </p>
                        </div>
                        <Badge variant="outline">out of {max}</Badge>
                      </div>
                      {s.content && (
                        <p className="mt-3 whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">
                          {s.content}
                        </p>
                      )}
                      <div className="mt-4 grid gap-3 sm:grid-cols-[120px_1fr_auto]">
                        <Input
                          type="number"
                          min={0}
                          max={max}
                          placeholder="Marks"
                          value={grades[s.id]?.marks ?? ""}
                          onChange={(e) =>
                            setGrades({
                              ...grades,
                              [s.id]: {
                                marks: e.target.value,
                                feedback: grades[s.id]?.feedback ?? "",
                              },
                            })
                          }
                        />
                        <Input
                          placeholder="Feedback"
                          maxLength={1000}
                          value={grades[s.id]?.feedback ?? ""}
                          onChange={(e) =>
                            setGrades({
                              ...grades,
                              [s.id]: {
                                marks: grades[s.id]?.marks ?? "",
                                feedback: e.target.value,
                              },
                            })
                          }
                        />
                        <Button
                          disabled={gradeSubmission.isPending}
                          onClick={() => gradeSubmission.mutate({ id: s.id, max })}
                        >
                          Save grade
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </TabsContent>

            <TabsContent value="exams" className="mt-6 space-y-6">
              <div className="rounded-lg border border-border bg-card p-5">
                <h3 className="font-display text-lg">Schedule an examination</h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="e-title">Title</Label>
                    <Input
                      id="e-title"
                      maxLength={150}
                      value={examForm.title}
                      onChange={(e) => setExamForm({ ...examForm, title: e.target.value })}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="e-date">Date</Label>
                    <DateField
                      id="e-date"
                      value={examForm.examDate}
                      onChange={(examDate) => setExamForm({ ...examForm, examDate })}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="e-max">Maximum marks</Label>
                    <Input
                      id="e-max"
                      type="number"
                      min={1}
                      max={1000}
                      value={examForm.maxMarks}
                      onChange={(e) => setExamForm({ ...examForm, maxMarks: e.target.value })}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="e-weight">Weightage (%)</Label>
                    <Input
                      id="e-weight"
                      type="number"
                      min={1}
                      max={100}
                      value={examForm.weightage}
                      onChange={(e) => setExamForm({ ...examForm, weightage: e.target.value })}
                      className="mt-1.5"
                    />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Button disabled={createExam.isPending} onClick={() => createExam.mutate()}>
                    {createExam.isPending ? "Scheduling…" : "Schedule examination"}
                  </Button>
                  <AutosaveBadge
                    status={examAutosave.status}
                    savedAt={examAutosave.savedAt}
                    restored={examAutosave.restored}
                  />
                </div>
              </div>

              {classExams.length === 0 ? (
                <EmptyState
                  title="No examinations yet"
                  body="Scheduled examinations for this class appear here."
                />
              ) : (
                <div className="rounded-lg border border-border bg-card p-5">
                  <div className="max-w-sm">
                    <Label>Examination</Label>
                    <Select
                      value={activeExamId}
                      onValueChange={(v) => {
                        setSelectedExam(v);
                        setExamMarks({});
                      }}
                    >
                      <SelectTrigger className="mt-1.5">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {classExams.map((e) => (
                          <SelectItem key={e.id} value={e.id}>
                            {e.title} · {new Date(e.exam_date).toLocaleDateString()}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {roster.length === 0 ? (
                    <p className="mt-5 text-sm text-muted-foreground">
                      No enrolled students to mark.
                    </p>
                  ) : (
                    <>
                      <ul className="mt-5 divide-y divide-border">
                        {roster.map((r) => {
                          const sid = r.students!.id;
                          const existing = resultByStudent.get(sid);
                          const max = Number(activeExam?.max_marks ?? 100);
                          return (
                            <li
                              key={sid}
                              className="flex flex-wrap items-center justify-between gap-3 py-3"
                            >
                              <span className="text-sm">
                                {r.students?.profiles?.full_name}{" "}
                                <span className="font-mono text-xs text-muted-foreground">
                                  {r.students?.roll_number}
                                </span>
                              </span>
                              <div className="flex items-center gap-3">
                                {existing && (
                                  <Badge variant="outline">
                                    {existing.marks_obtained}/{max} · {existing.grade ?? "—"}
                                  </Badge>
                                )}
                                <Input
                                  type="number"
                                  min={0}
                                  max={max}
                                  className="w-28"
                                  placeholder="Marks"
                                  value={
                                    examMarks[sid] ??
                                    (existing ? String(existing.marks_obtained) : "")
                                  }
                                  onChange={(e) =>
                                    setExamMarks({ ...examMarks, [sid]: e.target.value })
                                  }
                                />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                      <div className="mt-5 flex flex-wrap items-center gap-3">
                        <Button
                          disabled={saveExamMarks.isPending || !activeExamId}
                          onClick={() =>
                            saveExamMarks.mutate({
                              examId: activeExamId,
                              max: Number(activeExam?.max_marks ?? 100),
                            })
                          }
                        >
                          {saveExamMarks.isPending ? "Saving…" : "Save marks"}
                        </Button>
                        <AutosaveBadge
                          status={examMarksAutosave.status}
                          savedAt={examMarksAutosave.savedAt}
                          restored={examMarksAutosave.restored}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </TabsContent>

            <TabsContent value="insights" className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  AI-generated from student records — for guidance, not final evaluation. Results
                  are cached; regeneration is available every six hours.
                </p>
                {atRisk.length > 0 && <Badge variant="outline">{atRisk.length} flagged</Badge>}
              </div>
              {insightStudents.length === 0 ? (
                <EmptyState
                  title="No students to analyse"
                  body="Once students are enrolled in your classes their analyses appear here."
                />
              ) : (
                <div className="space-y-3">
                  {insightStudents.map((s) => (
                    <InsightPanel
                      key={s.id}
                      title={s.name}
                      subtitle={s.roll}
                      insight={insightsByStudent.get(s.id) ?? null}
                      pending={
                        teacherInsight.isPending && teacherInsight.variables?.studentId === s.id
                      }
                      cachedNote={insightNotes[s.id] ?? null}
                      onGenerate={() => teacherInsight.mutate({ studentId: s.id })}
                    />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="charts" className="mt-6 space-y-6">
              <p className="text-sm text-muted-foreground">
                Choose the picture style you like — bars, lines, area, mixed, radar or donut — or
                tap “Show numbers” to read the figures. Each chart can be saved as a CSV file.
              </p>

              <ChartExplorer
                title="How each class is doing"
                help="Class size next to exam and homework averages."
                data={classPerformance}
                xKey="klass"
                xLabel="Class"
                series={[
                  { key: "students", label: "Students" },
                  { key: "examAverage", label: "Exam average %" },
                  { key: "homeworkAverage", label: "Homework average %" },
                ]}
                kinds={["composed", "bar", "line", "area", "radar"]}
                defaultKind="composed"
                fileName="class-performance.csv"
                height={340}
              />

              <div className="grid gap-6 xl:grid-cols-2">
                <ChartExplorer
                  title="Exam results over time"
                  help="Class average with the best and lowest scores for every exam."
                  data={examTrend}
                  xKey="exam"
                  xLabel="Exam"
                  series={[
                    { key: "average", label: "Average %" },
                    { key: "best", label: "Best %" },
                    { key: "lowest", label: "Lowest %" },
                  ]}
                  kinds={["area", "line", "bar", "radar"]}
                  defaultKind="area"
                  fileName="exam-trend.csv"
                />

                <ChartExplorer
                  title="Homework progress"
                  help="Marked work, work waiting for marks, and students who have not handed in."
                  data={homeworkStatus}
                  xKey="title"
                  xLabel="Homework"
                  series={[
                    { key: "graded", label: "Marked" },
                    { key: "waiting", label: "Waiting" },
                    { key: "missing", label: "Not handed in" },
                  ]}
                  kinds={["stacked", "bar", "area", "line"]}
                  defaultKind="stacked"
                  fileName="homework-progress.csv"
                />

                <ChartExplorer
                  title="Grade spread"
                  help="How many students landed on each letter grade."
                  data={gradeMix}
                  xKey="grade"
                  xLabel="Grade"
                  series={[{ key: "students", label: "Students" }]}
                  kinds={["pie", "bar", "radar"]}
                  defaultKind="pie"
                  fileName="grade-spread.csv"
                />
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}
    </DashboardShell>
  );
}
