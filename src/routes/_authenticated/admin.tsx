import { createFileRoute } from "@tanstack/react-router";
import { AttendanceLottie } from "@/components/common/StudentLottie";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { BarMetricChart } from "@/components/dashboard/charts";
import { ChartExplorer } from "@/components/dashboard/ChartExplorer";

import { supabase } from "@/integrations/supabase/client";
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
import { useAuth } from "@/hooks/useAuth";
import { useServerFn } from "@tanstack/react-start";
import {
  generateStudentInsights,
  refreshAllInsights,
  type InsightRecord,
} from "@/lib/insights.functions";
import { InsightPanel } from "@/components/dashboard/InsightPanel";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Administration — Meridian Institute" },
      {
        name: "description",
        content:
          "Institution-wide administration: courses, classes, enrolments, analytics, reports and the activity audit trail.",
      },
      { property: "og:title", content: "Administration — Meridian Institute" },
      { property: "og:description", content: "Courses, enrolments, analytics and audit trail." },
    ],
  }),
  component: AdminDashboard,
});

const PAGE_SIZE = 10;

function toCsv(rows: Record<string, string | number>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]!);
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h] ?? "")).join(",")),
  ].join("\n");
}

function AdminDashboard() {
  const { roles, user } = useAuth();
  const queryClient = useQueryClient();
  const [studentPage, setStudentPage] = useState(0);
  const [courseForm, setCourseForm] = useState({
    code: "",
    title: "",
    department: "",
    description: "",
    credits: "3",
  });
  const [insightNotes, setInsightNotes] = useState<Record<string, string>>({});
  const [riskFilter, setRiskFilter] = useState<"all" | "flagged" | "none">("all");
  const [announcementForm, setAnnouncementForm] = useState({
    title: "",
    body: "",
    category: "General",
    pinned: false,
  });

  const runInsights = useServerFn(generateStudentInsights);
  const adminInsight = useMutation({
    mutationFn: ({ studentId, force }: { studentId: string; force?: boolean }) =>
      runInsights({ data: { studentId, force } }),
    onSuccess: (result, variables) => {
      setInsightNotes((prev) => ({
        ...prev,
        [variables.studentId]: result.cached
          ? `Cached — the six-hour window ends ${new Date(result.nextRefreshAt).toLocaleString()}. Use "Force regenerate" to bypass it.`
          : "",
      }));
      toast[result.cached ? "info" : "success"](
        result.cached ? "Showing the cached analysis" : "Analysis updated",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: () => toast.error("Analysis could not be generated right now."),
  });

  const runBatch = useServerFn(refreshAllInsights);
  const batchRefresh = useMutation({
    mutationFn: ({ force }: { force?: boolean }) => runBatch({ data: { force } }),
    onSuccess: (result) => {
      toast.success(
        `Refreshed ${result.regenerated} of ${result.considered} students (${result.skipped} still current, ${result.failed} failed).`,
      );
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: () => toast.error("Bulk refresh could not be completed."),
  });

  const isAdmin = roles.includes("admin");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard", user?.id],
    enabled: isAdmin,
    queryFn: async () => {
      const [
        students,
        teachers,
        courses,
        classes,
        enrollments,
        attendance,
        results,
        insights,
        activity,
        contacts,
        announcements,
        userRoles,
      ] = await Promise.all([
        supabase
          .from("students")
          .select("id, profile_id, roll_number, department, year, profiles(full_name, email)")
          .order("roll_number"),
        supabase
          .from("teachers")
          .select("id, profile_id, department, designation, profiles(full_name, email)"),
        supabase
          .from("courses")
          .select("id, code, title, department, credits, is_published")
          .order("code"),
        supabase.from("classes").select("id, term, section, teacher_id, courses(code, title)"),
        supabase
          .from("enrollments")
          .select(
            "id, status, class_id, student_id, students(roll_number, profiles(full_name)), classes(courses(code))",
          ),
        supabase.from("attendance").select("status, class_id, classes(courses(code))"),
        supabase
          .from("exam_results")
          .select("marks_obtained, examinations(max_marks, classes(courses(code)))"),
        supabase.from("student_insights").select("*"),
        supabase
          .from("activity_log")
          .select("id, action, entity, created_at")
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("contact_submissions")
          .select("id, name, email, message, status, created_at")
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("announcements")
          .select("id, title, body, category, pinned, is_published, published_at")
          .order("pinned", { ascending: false })
          .order("published_at", { ascending: false })
          .limit(50),
        supabase.from("user_roles").select("id, user_id, role"),
      ]);
      const roleRows = userRoles.data ?? [];
      const activeStudentIds = new Set(
        roleRows.filter((row) => row.role === "student").map((row) => row.user_id),
      );
      const activeTeacherIds = new Set(
        roleRows.filter((row) => row.role === "teacher").map((row) => row.user_id),
      );
      return {
        students: (students.data ?? []).filter((student) =>
          activeStudentIds.has(student.profile_id),
        ),
        teachers: (teachers.data ?? []).filter((teacher) =>
          activeTeacherIds.has(teacher.profile_id),
        ),
        courses: courses.data ?? [],
        classes: classes.data ?? [],
        enrollments: enrollments.data ?? [],
        attendance: attendance.data ?? [],
        results: results.data ?? [],
        insights: insights.data ?? [],
        activity: activity.data ?? [],
        contacts: contacts.data ?? [],
        announcements: announcements.data ?? [],
        userRoles: roleRows,
      };
    },
  });

  // Keep the role and its matching academic record in sync in one database operation.
  const changeRole = useMutation({
    mutationFn: async ({ profileId, make }: { profileId: string; make: "teacher" | "student" }) => {
      const { error } = await supabase.rpc("set_user_role", {
        _user_id: profileId,
        _role: make,
      });
      if (error) throw error;
    },
    onSuccess: (_r, v) => {
      toast.success(
        v.make === "teacher"
          ? "They are now a teacher. Their faculty portal is ready."
          : "They are now a student. Their student portal is ready.",
      );
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not change the role"),
  });

  const createAnnouncement = useMutation({
    mutationFn: async () => {
      const title = announcementForm.title.trim();
      const body = announcementForm.body.trim();
      if (title.length < 4) throw new Error("Enter an announcement title");
      if (body.length < 10) throw new Error("Enter the notice text");
      const { error } = await supabase.from("announcements").insert({
        title: title.slice(0, 150),
        body: body.slice(0, 1500),
        category: announcementForm.category.trim().slice(0, 40) || "General",
        pinned: announcementForm.pinned,
        is_published: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Announcement published");
      setAnnouncementForm({ title: "", body: "", category: "General", pinned: false });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not publish"),
  });

  const updateAnnouncement = useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: { is_published?: boolean; pinned?: boolean };
    }) => {
      const { error } = await supabase.from("announcements").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] }),
    onError: () => toast.error("Could not update the announcement"),
  });

  const deleteAnnouncement = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("announcements").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Announcement removed");
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: () => toast.error("Could not remove the announcement"),
  });

  const createCourse = useMutation({
    mutationFn: async () => {
      const code = courseForm.code.trim().toUpperCase();
      if (!/^[A-Z]{2,4}\d{3}$/.test(code)) throw new Error("Use a code such as CS101");
      if (courseForm.title.trim().length < 3) throw new Error("Enter a course title");
      if (courseForm.department.trim().length < 2) throw new Error("Enter a department");
      const credits = Number(courseForm.credits);
      if (!Number.isInteger(credits) || credits < 1 || credits > 12)
        throw new Error("Credits must be between 1 and 12");
      const { error } = await supabase.from("courses").insert({
        code,
        title: courseForm.title.trim().slice(0, 150),
        department: courseForm.department.trim().slice(0, 80),
        description: courseForm.description.trim().slice(0, 2000),
        credits,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Course created");
      setCourseForm({ code: "", title: "", department: "", description: "", credits: "3" });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not create course"),
  });

  const setEnrollmentStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "active" | "rejected" }) => {
      const { error } = await supabase.from("enrollments").update({ status }).eq("id", id);
      if (error) throw error;
      await supabase.from("activity_log").insert({
        user_id: (await supabase.auth.getUser()).data.user?.id ?? null,
        action: `enrollment_${status}`,
        entity: "enrollments",
        entity_id: id,
      });
    },
    onSuccess: () => {
      toast.success("Enrolment updated");
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: () => toast.error("Could not update the enrolment"),
  });

  // ---- Attendance: admins can mark any class, and assign a teacher to a class ----
  const [attClass, setAttClass] = useState("");
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attMarks, setAttMarks] = useState<Record<string, "present" | "late" | "absent">>({});

  const activeAttClass = attClass || data?.classes[0]?.id || "";

  const attRoster = useMemo(
    () =>
      (data?.enrollments ?? []).filter(
        (e) => e.class_id === activeAttClass && e.status === "active",
      ),
    [data, activeAttClass],
  );

  const savedAttendance = useQuery({
    queryKey: ["admin-attendance", activeAttClass, attDate],
    enabled: Boolean(isAdmin && activeAttClass && attDate),
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("attendance")
        .select("student_id, status")
        .eq("class_id", activeAttClass)
        .eq("date", attDate);
      if (error) throw error;
      return rows ?? [];
    },
  });

  const savedAttMarks = useMemo(() => {
    const map: Record<string, "present" | "late" | "absent"> = {};
    for (const row of savedAttendance.data ?? []) {
      map[row.student_id] = row.status as "present" | "late" | "absent";
    }
    return map;
  }, [savedAttendance.data]);

  const attMarkFor = (studentId: string) =>
    attMarks[studentId] ?? savedAttMarks[studentId] ?? "present";

  const setAllAtt = (status: "present" | "late" | "absent") => {
    const next = { ...attMarks };
    for (const e of attRoster) if (e.student_id) next[e.student_id] = status;
    setAttMarks(next);
  };

  const saveAdminAttendance = useMutation({
    mutationFn: async () => {
      if (!activeAttClass) throw new Error("Choose a class first");
      const rows = attRoster.map((e) => ({
        class_id: activeAttClass,
        student_id: e.student_id,
        date: attDate,
        status: attMarkFor(e.student_id),
      }));
      if (!rows.length) throw new Error("This class has no approved students yet");
      const { error } = await supabase
        .from("attendance")
        .upsert(rows, { onConflict: "class_id,student_id,date" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Attendance saved");
      setAttMarks({});
      queryClient.invalidateQueries({ queryKey: ["admin-attendance"] });
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save attendance"),
  });

  const assignTeacher = useMutation({
    mutationFn: async ({ classId, teacherId }: { classId: string; teacherId: string | null }) => {
      const { error } = await supabase
        .from("classes")
        .update({ teacher_id: teacherId })
        .eq("id", classId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Teacher updated for this class");
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
    onError: () => toast.error("Could not change the teacher"),
  });

  const attendanceByCourse = useMemo(() => {
    const map = new Map<string, { present: number; total: number }>();
    for (const row of data?.attendance ?? []) {
      const code = row.classes?.courses?.code ?? "—";
      const entry = map.get(code) ?? { present: 0, total: 0 };
      entry.total += 1;
      if (row.status !== "absent") entry.present += 1;
      map.set(code, entry);
    }
    return Array.from(map, ([code, v]) => ({
      code,
      percent: v.total ? Math.round((v.present / v.total) * 100) : 0,
    }));
  }, [data]);

  const performanceByCourse = useMemo(() => {
    const map = new Map<string, { sum: number; n: number }>();
    for (const r of data?.results ?? []) {
      const code = r.examinations?.classes?.courses?.code ?? "—";
      const max = Number(r.examinations?.max_marks) || 0;
      if (!max) continue;
      const entry = map.get(code) ?? { sum: 0, n: 0 };
      entry.sum += (Number(r.marks_obtained) / max) * 100;
      entry.n += 1;
      map.set(code, entry);
    }
    return Array.from(map, ([code, v]) => ({ code, average: Math.round(v.sum / v.n) }));
  }, [data]);

  const courseReport = useMemo(() => {
    const attendance = new Map(attendanceByCourse.map((r) => [r.code, r.percent]));
    const performance = new Map(performanceByCourse.map((r) => [r.code, r.average]));
    const enrolled = new Map<string, number>();
    for (const e of data?.enrollments ?? []) {
      if (e.status !== "active") continue;
      const code = e.classes?.courses?.code ?? "—";
      enrolled.set(code, (enrolled.get(code) ?? 0) + 1);
    }
    return (data?.courses ?? []).map((c) => ({
      Code: c.code,
      Course: c.title,
      Department: c.department,
      Enrolled: enrolled.get(c.code) ?? 0,
      "Attendance %": attendance.get(c.code) ?? 0,
      "Average score %": performance.get(c.code) ?? 0,
    }));
  }, [data, attendanceByCourse, performanceByCourse]);

  const riskSummary = useMemo(() => {
    const counts = { low: 0, medium: 0, high: 0 };
    for (const i of data?.insights ?? []) {
      counts[i.risk_level as keyof typeof counts] += 1;
    }
    return counts;
  }, [data]);

  // Datasets for the advanced (multi-series) visualisations.
  const courseMatrix = useMemo(
    () =>
      courseReport.map((r) => ({
        code: String(r.Code),
        enrolled: Number(r.Enrolled),
        attendance: Number(r["Attendance %"]),
        score: Number(r["Average score %"]),
      })),
    [courseReport],
  );

  const departmentMix = useMemo(() => {
    const map = new Map<string, { department: string; courses: number; students: number }>();
    for (const c of data?.courses ?? []) {
      const entry = map.get(c.department) ?? { department: c.department, courses: 0, students: 0 };
      entry.courses += 1;
      map.set(c.department, entry);
    }
    for (const s of data?.students ?? []) {
      const entry = map.get(s.department) ?? { department: s.department, courses: 0, students: 0 };
      entry.students += 1;
      map.set(s.department, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.students - a.students);
  }, [data]);

  const riskMix = useMemo(
    () => [
      { level: "Doing fine", students: riskSummary.low },
      { level: "Needs a look", students: riskSummary.medium },
      { level: "Needs help now", students: riskSummary.high },
    ],
    [riskSummary],
  );

  const enrolmentMix = useMemo(() => {
    const map = new Map<
      string,
      { code: string; active: number; pending: number; rejected: number }
    >();
    for (const e of data?.enrollments ?? []) {
      const code = e.classes?.courses?.code ?? "—";
      const entry = map.get(code) ?? { code, active: 0, pending: 0, rejected: 0 };
      if (e.status === "active") entry.active += 1;
      else if (e.status === "pending") entry.pending += 1;
      else if (e.status === "rejected") entry.rejected += 1;
      map.set(code, entry);
    }
    return Array.from(map.values());
  }, [data]);

  function download(name: string, rows: Record<string, string | number>[]) {
    if (!rows.length) {
      toast.error("There is nothing to export yet");
      return;
    }
    const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!isAdmin) {
    return (
      <DashboardShell role="admin" title="Administration">
        <EmptyState
          title="Administrator access required"
          body="Your account does not hold the administrator role."
        />
      </DashboardShell>
    );
  }

  if (isLoading || !data) {
    return (
      <DashboardShell role="admin" title="Administration">
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-lg" />
          ))}
        </div>
      </DashboardShell>
    );
  }

  const pendingEnrollments = data.enrollments.filter((e) => e.status === "pending");
  const insightsByStudent = new Map<string, InsightRecord>(
    data.insights.map((i) => [i.student_id, i as unknown as InsightRecord]),
  );
  const insightStudents = data.students
    .map((s) => ({
      id: s.id,
      name: s.profiles?.full_name || s.profiles?.email || "Student",
      roll: s.roll_number,
      insight: insightsByStudent.get(s.id) ?? null,
    }))
    .filter((s) =>
      riskFilter === "all"
        ? true
        : riskFilter === "flagged"
          ? s.insight && s.insight.risk_level !== "low"
          : !s.insight,
    );

  const studentPages = Math.max(1, Math.ceil(data.students.length / PAGE_SIZE));
  const currentPage = Math.min(studentPage, studentPages - 1);
  const studentRows = data.students.slice(
    currentPage * PAGE_SIZE,
    currentPage * PAGE_SIZE + PAGE_SIZE,
  );
  const teacherProfileIds = new Set(
    data.userRoles.filter((r) => r.role === "teacher").map((r) => r.user_id),
  );

  return (
    <DashboardShell
      role="admin"
      title="School overview"
      subtitle="Everything about your students, teachers and courses in one place"
      help={[
        "The boxes below give you a quick count of students, teachers, courses and join requests waiting.",
        "Use the buttons to move around: People to see everyone, Courses to add or edit a course, Join requests to approve students.",
        "Reports and Smart tips explain how everyone is doing, and History shows what changed recently.",
      ]}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Students" value={String(data.students.length)} />
        <StatCard label="Teachers" value={String(data.teachers.length)} />
        <StatCard label="Courses" value={String(data.courses.length)} />
        <StatCard
          label="Join requests waiting"
          value={String(pendingEnrollments.length)}
          tone={pendingEnrollments.length ? "warning" : "default"}
          hint={pendingEnrollments.length ? "Needs your approval" : "All caught up"}
        />
      </div>

      <Tabs defaultValue="analytics" className="mt-8">
        <TabsList className={friendlyTabsList}>
          <TabsTrigger value="analytics" className={friendlyTab}>
            Overview
          </TabsTrigger>
          <TabsTrigger value="people" className={friendlyTab}>
            People
          </TabsTrigger>
          <TabsTrigger value="catalogue" className={friendlyTab}>
            Courses
          </TabsTrigger>
          <TabsTrigger value="enrolment" className={friendlyTab}>
            Join requests
          </TabsTrigger>
          <TabsTrigger value="attendance" className={friendlyTab}>
            Attendance
          </TabsTrigger>

          <TabsTrigger value="insights" className={friendlyTab}>
            Smart tips
          </TabsTrigger>
          <TabsTrigger value="announcements" className={friendlyTab}>
            News
          </TabsTrigger>
          <TabsTrigger value="messages" className={friendlyTab}>
            Messages
          </TabsTrigger>
          <TabsTrigger value="reports" className={friendlyTab}>
            Reports
          </TabsTrigger>
          <TabsTrigger value="charts" className={friendlyTab}>
            Charts
          </TabsTrigger>

          <TabsTrigger value="audit" className={friendlyTab}>
            History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="analytics" className="mt-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-card p-5">
              <h3 className="text-sm font-medium">Attendance by course</h3>
              {attendanceByCourse.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">No attendance recorded yet.</p>
              ) : (
                <div className="mt-4 h-64">
                  <BarMetricChart data={attendanceByCourse} xKey="code" barKey="percent" />
                </div>
              )}
            </div>
            <div className="rounded-lg border border-border bg-card p-5">
              <h3 className="text-sm font-medium">Average exam performance</h3>
              {performanceByCourse.length === 0 ? (
                <p className="mt-6 text-sm text-muted-foreground">No results recorded yet.</p>
              ) : (
                <div className="mt-4 h-64">
                  <BarMetricChart
                    data={performanceByCourse}
                    xKey="code"
                    barKey="average"
                    color="var(--color-chart-2)"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              onClick={() =>
                download(
                  "attendance-report.csv",
                  attendanceByCourse.map((r) => ({
                    course: r.code,
                    attendance_percent: r.percent,
                  })),
                )
              }
            >
              <Download className="mr-1.5 h-4 w-4" /> Attendance CSV
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                download(
                  "risk-analysis.csv",
                  data.insights.map((i) => ({
                    student_id: i.student_id,
                    risk_level: i.risk_level,
                    summary: i.trend_summary,
                  })),
                )
              }
            >
              <Download className="mr-1.5 h-4 w-4" /> Risk analysis CSV
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              Print / save as PDF
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="people" className="mt-6 space-y-6">
          <div className="rounded-lg border border-border bg-card">
            <div className="border-b border-border px-5 py-3">
              <h3 className="text-sm font-medium">Students</h3>
              <p className="text-xs text-muted-foreground">
                Press “Make teacher” to give someone teacher powers. They will see the teacher
                dashboard after logging out and back in.
              </p>
            </div>
            {studentRows.length === 0 ? (
              <p className="px-5 py-8 text-sm text-muted-foreground">No students registered yet.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {studentRows.map((s) => (
                  <li
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                  >
                    <span>{s.profiles?.full_name || s.profiles?.email}</span>
                    <span className="flex flex-wrap items-center gap-3 text-muted-foreground">
                      <span>
                        <span className="font-mono text-xs">{s.roll_number}</span> · {s.department}{" "}
                        · Year {s.year}
                      </span>
                      {teacherProfileIds.has(s.profile_id) ? (
                        <Badge variant="secondary">Teacher</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={changeRole.isPending}
                          onClick={() =>
                            changeRole.mutate({ profileId: s.profile_id, make: "teacher" })
                          }
                        >
                          Make teacher
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {studentPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-5 py-3 text-sm">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage === 0}
                  onClick={() => setStudentPage(currentPage - 1)}
                >
                  Previous
                </Button>
                <span className="text-muted-foreground">
                  Page {currentPage + 1} of {studentPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= studentPages - 1}
                  onClick={() => setStudentPage(currentPage + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border bg-card">
            <h3 className="border-b border-border px-5 py-3 text-sm font-medium">Faculty</h3>
            {data.teachers.length === 0 ? (
              <p className="px-5 py-8 text-sm text-muted-foreground">No faculty records yet.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {data.teachers.map((t) => (
                  <li
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                  >
                    <span>{t.profiles?.full_name || t.profiles?.email}</span>
                    <span className="flex flex-wrap items-center gap-3 text-muted-foreground">
                      <span>
                        {t.designation} · {t.department}
                      </span>
                      {teacherProfileIds.has(t.profile_id) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={changeRole.isPending}
                          onClick={() =>
                            changeRole.mutate({ profileId: t.profile_id, make: "student" })
                          }
                        >
                          Remove teacher access
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="catalogue" className="mt-6 space-y-6">
          <div className="rounded-lg border border-border bg-card p-5">
            <h3 className="font-display text-lg">Add a course</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="c-code">Code</Label>
                <Input
                  id="c-code"
                  placeholder="CS101"
                  value={courseForm.code}
                  maxLength={8}
                  onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="c-title">Title</Label>
                <Input
                  id="c-title"
                  value={courseForm.title}
                  maxLength={150}
                  onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="c-dept">Department</Label>
                <Input
                  id="c-dept"
                  value={courseForm.department}
                  maxLength={80}
                  onChange={(e) => setCourseForm({ ...courseForm, department: e.target.value })}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label htmlFor="c-credits">Credits</Label>
                <Select
                  value={courseForm.credits}
                  onValueChange={(v) => setCourseForm({ ...courseForm, credits: v })}
                >
                  <SelectTrigger id="c-credits" className="mt-1.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="c-desc">Description</Label>
                <Textarea
                  id="c-desc"
                  rows={3}
                  maxLength={2000}
                  value={courseForm.description}
                  onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                  className="mt-1.5"
                />
              </div>
            </div>
            <Button
              className="mt-4"
              disabled={createCourse.isPending}
              onClick={() => createCourse.mutate()}
            >
              Create course
            </Button>
          </div>

          <div className="rounded-lg border border-border bg-card">
            <ul className="divide-y divide-border text-sm">
              {data.courses.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3"
                >
                  <span>
                    <span className="font-mono text-xs text-muted-foreground">{c.code}</span>{" "}
                    {c.title}
                  </span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {c.department} · {c.credits} cr
                    <Badge variant={c.is_published ? "secondary" : "outline"}>
                      {c.is_published ? "published" : "hidden"}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </TabsContent>

        <TabsContent value="enrolment" className="mt-6">
          {pendingEnrollments.length === 0 ? (
            <EmptyState
              title="No pending requests"
              body="New enrolment requests will appear here."
            />
          ) : (
            <div className="rounded-lg border border-border bg-card">
              <ul className="divide-y divide-border text-sm">
                {pendingEnrollments.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                  >
                    <span>
                      {e.students?.profiles?.full_name}{" "}
                      <span className="font-mono text-xs text-muted-foreground">
                        {e.students?.roll_number}
                      </span>{" "}
                      → {e.classes?.courses?.code}
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => setEnrollmentStatus.mutate({ id: e.id, status: "active" })}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEnrollmentStatus.mutate({ id: e.id, status: "rejected" })}
                      >
                        Reject
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </TabsContent>

        <TabsContent value="attendance" className="mt-6 space-y-6">
          <AttendanceLottie className="h-20 w-full max-w-[349px]" />
          <div className="rounded-lg border border-border bg-card p-5">
            <h3 className="font-display text-lg">Mark present or absent</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick a class and a day, then tap Present, Late or Absent next to each student and
              press Save. Everyone starts as Present, so you only change the ones who were away.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label>Class</Label>
                <Select
                  value={activeAttClass}
                  onValueChange={(v) => {
                    setAttClass(v);
                    setAttMarks({});
                  }}
                >
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder="Choose a class" />
                  </SelectTrigger>
                  <SelectContent>
                    {(data?.classes ?? []).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.courses?.code} — {c.courses?.title} (section {c.section})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="admin-att-date">Day</Label>
                <DateField
                  id="admin-att-date"
                  value={attDate}
                  onChange={(d) => {
                    setAttDate(d);
                    setAttMarks({});
                  }}
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label>Class teacher</Label>
                <Select
                  value={
                    (data?.classes ?? []).find((c) => c.id === activeAttClass)?.teacher_id ?? "none"
                  }
                  onValueChange={(v) =>
                    assignTeacher.mutate({
                      classId: activeAttClass,
                      teacherId: v === "none" ? null : v,
                    })
                  }
                >
                  <SelectTrigger className="mt-1.5">
                    <SelectValue placeholder="No teacher yet" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No teacher yet</SelectItem>
                    {(data?.teachers ?? []).map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.profiles?.full_name || t.profiles?.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-muted-foreground">
                  The teacher you pick can mark this class from their own dashboard.
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setAllAtt("present")}>
                Mark everyone present
              </Button>
              <Button variant="outline" size="sm" onClick={() => setAllAtt("absent")}>
                Mark everyone absent
              </Button>
            </div>

            {savedAttendance.data && savedAttendance.data.length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                Attendance was already saved for this day — the buttons below show what was
                recorded. Change anything and save again to update it.
              </p>
            )}

            {attRoster.length === 0 ? (
              <div className="mt-5">
                <EmptyState
                  title="No approved students in this class"
                  body="Approve their join requests first, then come back to mark attendance."
                />
              </div>
            ) : (
              <>
                <ul className="mt-5 divide-y divide-border">
                  {attRoster.map((e) => {
                    const current = attMarkFor(e.student_id);
                    return (
                      <li
                        key={e.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <span className="text-sm">
                          {e.students?.profiles?.full_name}{" "}
                          <span className="font-mono text-xs text-muted-foreground">
                            {e.students?.roll_number}
                          </span>
                        </span>
                        <div className="flex gap-1.5">
                          {(["present", "late", "absent"] as const).map((s) => (
                            <Button
                              key={s}
                              size="sm"
                              className="capitalize"
                              variant={
                                current === s
                                  ? s === "absent"
                                    ? "destructive"
                                    : "default"
                                  : "outline"
                              }
                              onClick={() => setAttMarks({ ...attMarks, [e.student_id]: s })}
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
                  disabled={saveAdminAttendance.isPending}
                  onClick={() => saveAdminAttendance.mutate()}
                >
                  {saveAdminAttendance.isPending ? "Saving…" : "Save attendance"}
                </Button>
              </>
            )}
          </div>
        </TabsContent>

        <TabsContent value="insights" className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Cached analyses generated from each student's record. Regeneration is limited to once
              every six hours; administrators can force an immediate refresh.
            </p>
            <div className="flex items-center gap-2">
              <Select
                value={riskFilter}
                onValueChange={(v) => setRiskFilter(v as typeof riskFilter)}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All students</SelectItem>
                  <SelectItem value="flagged">Flagged only</SelectItem>
                  <SelectItem value="none">Not yet analysed</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="secondary"
                disabled={batchRefresh.isPending}
                onClick={() => batchRefresh.mutate({})}
              >
                {batchRefresh.isPending ? "Refreshing…" : "Refresh stale insights"}
              </Button>
              <Button
                variant="ghost"
                disabled={batchRefresh.isPending}
                onClick={() => batchRefresh.mutate({ force: true })}
              >
                Force refresh all
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  download(
                    "student-insights.csv",
                    data.insights.map((i) => ({
                      student_id: i.student_id,
                      risk_level: i.risk_level,
                      summary: i.trend_summary,
                      generated_at: i.generated_at,
                    })),
                  )
                }
              >
                <Download className="mr-1.5 h-4 w-4" /> Export
              </Button>
            </div>
          </div>

          {insightStudents.length === 0 ? (
            <EmptyState title="Nothing to show" body="No students match this filter." />
          ) : (
            <div className="space-y-3">
              {insightStudents.map((s) => (
                <div key={s.id} className="space-y-2">
                  <InsightPanel
                    title={s.name}
                    subtitle={s.roll}
                    insight={s.insight}
                    pending={adminInsight.isPending && adminInsight.variables?.studentId === s.id}
                    cachedNote={insightNotes[s.id] ?? null}
                    onGenerate={() => adminInsight.mutate({ studentId: s.id })}
                  />
                  {s.insight && (
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={adminInsight.isPending}
                        onClick={() => adminInsight.mutate({ studentId: s.id, force: true })}
                      >
                        Force regenerate
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="announcements" className="mt-6 space-y-6">
          <form
            className="grid gap-4 rounded-lg border border-border bg-card p-5 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              createAnnouncement.mutate();
            }}
          >
            <div>
              <Label htmlFor="a-title">Title</Label>
              <Input
                id="a-title"
                value={announcementForm.title}
                maxLength={150}
                onChange={(e) =>
                  setAnnouncementForm({ ...announcementForm, title: e.target.value })
                }
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="a-category">Category</Label>
              <Input
                id="a-category"
                value={announcementForm.category}
                maxLength={40}
                onChange={(e) =>
                  setAnnouncementForm({ ...announcementForm, category: e.target.value })
                }
                className="mt-1.5"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="a-body">Notice</Label>
              <Textarea
                id="a-body"
                rows={3}
                value={announcementForm.body}
                maxLength={1500}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, body: e.target.value })}
                className="mt-1.5"
              />
            </div>
            <div className="sm:col-span-2 flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <input
                  type="checkbox"
                  checked={announcementForm.pinned}
                  onChange={(e) =>
                    setAnnouncementForm({ ...announcementForm, pinned: e.target.checked })
                  }
                />
                Pin to the top of the notice board
              </label>
              <Button type="submit" disabled={createAnnouncement.isPending}>
                Publish announcement
              </Button>
            </div>
          </form>

          {data.announcements.length === 0 ? (
            <EmptyState
              title="No announcements"
              body="Published notices appear on the public site."
            />
          ) : (
            <div className="space-y-3">
              {data.announcements.map((a) => (
                <div key={a.id} className="rounded-lg border border-border bg-card p-5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{a.title}</span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {a.category} · {new Date(a.published_at).toLocaleDateString()}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          updateAnnouncement.mutate({
                            id: a.id,
                            patch: { is_published: !a.is_published },
                          })
                        }
                      >
                        {a.is_published ? "Unpublish" : "Publish"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          updateAnnouncement.mutate({ id: a.id, patch: { pinned: !a.pinned } })
                        }
                      >
                        {a.pinned ? "Unpin" : "Pin"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => deleteAnnouncement.mutate(a.id)}
                      >
                        Delete
                      </Button>
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="messages" className="mt-6">
          {data.contacts.length === 0 ? (
            <EmptyState
              title="No enquiries"
              body="Messages from the contact form will appear here."
            />
          ) : (
            <div className="space-y-3">
              {data.contacts.map((c) => (
                <div key={c.id} className="rounded-lg border border-border bg-card p-5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      {c.name} · {c.email}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(c.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{c.message}</p>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="reports" className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Low risk" value={String(riskSummary.low)} />
            <StatCard
              label="Medium risk"
              value={String(riskSummary.medium)}
              tone={riskSummary.medium ? "warning" : "default"}
            />
            <StatCard
              label="High risk"
              value={String(riskSummary.high)}
              tone={riskSummary.high ? "danger" : "default"}
            />
          </div>

          <div className="rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div>
                <h3 className="text-sm font-medium">Comparative course report</h3>
                <p className="text-xs text-muted-foreground">
                  Enrolment, attendance and examination performance across the catalogue.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => download("course-report.csv", courseReport)}
              >
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            </div>
            {courseReport.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No data yet" body="Reports appear once courses have activity." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="px-5 py-3">Code</th>
                      <th className="px-5 py-3">Course</th>
                      <th className="px-5 py-3">Department</th>
                      <th className="px-5 py-3">Enrolled</th>
                      <th className="px-5 py-3">Attendance</th>
                      <th className="px-5 py-3">Average score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {courseReport.map((r) => (
                      <tr key={r.Code}>
                        <td className="px-5 py-3 font-mono text-xs">{r.Code}</td>
                        <td className="px-5 py-3">{r.Course}</td>
                        <td className="px-5 py-3 text-muted-foreground">{r.Department}</td>
                        <td className="px-5 py-3">{r.Enrolled}</td>
                        <td className="px-5 py-3">
                          <Badge variant={r["Attendance %"] < 75 ? "destructive" : "outline"}>
                            {r["Attendance %"]}%
                          </Badge>
                        </td>
                        <td className="px-5 py-3">
                          <Badge variant={r["Average score %"] < 50 ? "destructive" : "outline"}>
                            {r["Average score %"]}%
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <h3 className="text-sm font-medium">Weak areas &amp; risk analysis</h3>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  download(
                    "risk-report.csv",
                    data.students.map((s) => {
                      const i = insightsByStudent.get(s.id);
                      return {
                        Roll: s.roll_number,
                        Student: s.profiles?.full_name ?? "",
                        Risk: i?.risk_level ?? "not analysed",
                        "Weak subjects": (i?.weak_subjects ?? []).join("; "),
                        Recommendations: (i?.recommendations ?? []).join("; "),
                      };
                    }),
                  )
                }
              >
                <Download className="mr-2 h-4 w-4" />
                Export CSV
              </Button>
            </div>
            <ul className="divide-y divide-border text-sm">
              {data.students.slice(0, 20).map((s) => {
                const i = insightsByStudent.get(s.id);
                return (
                  <li key={s.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {s.profiles?.full_name || "Student"}{" "}
                        <span className="font-mono text-xs text-muted-foreground">
                          {s.roll_number}
                        </span>
                      </span>
                      <Badge variant={i && i.risk_level !== "low" ? "destructive" : "outline"}>
                        {i?.risk_level ?? "not analysed"}
                      </Badge>
                    </div>
                    {i && (i.weak_subjects?.length ?? 0) > 0 && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Weak areas: {i.weak_subjects.join(", ")}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </TabsContent>

        <TabsContent value="charts" className="mt-6 space-y-6">
          <p className="text-sm text-muted-foreground">
            Pick any picture style — bars, lines, area, mixed, radar or donut — or tap “Show
            numbers” to read the exact figures. Every chart can be saved as a CSV file.
          </p>

          <ChartExplorer
            title="Course health — students, attendance and scores"
            help="Compare how full a course is with how well students attend and score."
            data={courseMatrix}
            xKey="code"
            xLabel="Course"
            series={[
              { key: "enrolled", label: "Students" },
              { key: "attendance", label: "Attendance %" },
              { key: "score", label: "Average score %" },
            ]}
            kinds={["composed", "bar", "line", "area", "radar", "scatter"]}
            defaultKind="composed"
            fileName="course-health.csv"
            height={360}
          />

          <div className="grid gap-6 xl:grid-cols-2">
            <ChartExplorer
              title="Join requests by course"
              help="Approved, waiting and declined requests stacked side by side."
              data={enrolmentMix}
              xKey="code"
              xLabel="Course"
              series={[
                { key: "active", label: "Approved" },
                { key: "pending", label: "Waiting" },
                { key: "rejected", label: "Declined" },
              ]}
              kinds={["stacked", "bar", "area", "line"]}
              defaultKind="stacked"
              fileName="join-requests.csv"
            />

            <ChartExplorer
              title="Students who may need help"
              help="Based on the smart tips generated for each student."
              data={riskMix}
              xKey="level"
              xLabel="Group"
              series={[{ key: "students", label: "Students" }]}
              kinds={["pie", "bar", "radar"]}
              defaultKind="pie"
              fileName="risk-mix.csv"
            />

            <ChartExplorer
              title="Departments — courses and students"
              data={departmentMix}
              xKey="department"
              xLabel="Department"
              series={[
                { key: "students", label: "Students" },
                { key: "courses", label: "Courses" },
              ]}
              kinds={["bar", "stacked", "radar", "line"]}
              fileName="departments.csv"
            />
          </div>
        </TabsContent>

        <TabsContent value="audit" className="mt-6">
          {data.activity.length === 0 ? (
            <EmptyState
              title="No activity yet"
              body="Grade, attendance and enrolment changes are logged here."
            />
          ) : (
            <div className="rounded-lg border border-border bg-card">
              <ul className="divide-y divide-border text-sm">
                {data.activity.map((a) => (
                  <li key={a.id} className="flex items-center justify-between px-5 py-3">
                    <span>
                      {a.action} · <span className="text-muted-foreground">{a.entity}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(a.created_at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </DashboardShell>
  );
}
