import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Loader2, MapPin, Users } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { courseImage } from "@/lib/course-images";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/courses/$courseId")({
  head: () => ({
    meta: [
      { title: "Course details — Meridian Institute" },
      {
        name: "description",
        content:
          "Syllabus, schedule, instructor, prerequisites and available seats for this Meridian Institute course.",
      },
      { property: "og:title", content: "Course details — Meridian Institute" },
      {
        property: "og:description",
        content: "Syllabus, schedule, instructor, prerequisites and available seats.",
      },
    ],
  }),
  component: CourseDetailPage,
});

function CourseDetailPage() {
  const { courseId } = Route.useParams();
  const { user, role } = useAuth();
  const queryClient = useQueryClient();

  const { data: myEnrolments } = useQuery({
    queryKey: ["my-enrolments", user?.id],
    enabled: Boolean(user) && role === "student",
    queryFn: async () => {
      const { data, error } = await supabase.from("enrollments").select("class_id, status");
      if (error) throw error;
      return data ?? [];
    },
  });

  const enrol = useMutation({
    mutationFn: async (classId: string) => {
      const { data: student, error: studentError } = await supabase
        .from("students")
        .select("id")
        .eq("profile_id", user!.id)
        .maybeSingle();
      if (studentError) throw studentError;
      if (!student) throw new Error("No student record found for this account.");
      const { error } = await supabase
        .from("enrollments")
        .insert({ student_id: student.id, class_id: classId, status: "pending" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Enrolment requested — admissions will review it shortly.");
      queryClient.invalidateQueries({ queryKey: ["my-enrolments", user?.id] });
    },
    onError: (e: Error) => toast.error(e.message || "Could not request enrolment."),
  });

  const enrolmentFor = (classId: string) =>
    myEnrolments?.find((e) => e.class_id === classId)?.status ?? null;

  const { data, isLoading, error } = useQuery({
    queryKey: ["public-course", courseId],
    queryFn: async () => {
      const { data: course, error: courseError } = await supabase
        .from("courses")
        .select(
          "id, code, title, description, department, level, credits, duration_weeks, seats, prerequisites, is_published, created_at",
        )
        .eq("id", courseId)
        .maybeSingle();
      if (courseError) throw courseError;
      if (!course) return null;

      const { data: sections, error: classError } = await supabase.rpc("list_course_sections", {
        _course_id: courseId,
      });
      if (classError) throw classError;

      const classes = (sections ?? []).map((s) => ({
        id: s.id,
        term: s.term,
        section: s.section,
        schedule: s.schedule,
        room: s.room,
        teachers: s.department
          ? { department: s.department, designation: s.designation, name: s.teacher_name }
          : null,
      }));

      return { course, classes };
    },
  });

  return (
    <PublicLayout>
      <div className="mx-auto w-full max-w-4xl px-5 py-12">
        <Link
          to="/courses"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> All courses
        </Link>

        {error ? (
          <p className="mt-10 text-sm text-destructive">This course could not be loaded.</p>
        ) : isLoading ? (
          <div className="mt-8 space-y-4">
            <Skeleton className="h-10 w-2/3" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : !data ? (
          <div className="mt-16 rounded-lg border border-dashed border-border py-16 text-center">
            <h1 className="font-display text-2xl">Course not found</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              It may have been withdrawn from the catalogue.
            </p>
          </div>
        ) : (
          <article className="mt-8">
            <div className="mb-8 aspect-[21/9] w-full overflow-hidden rounded-xl border border-border bg-muted">
              <img
                src={courseImage(data.course.code, data.course.department)}
                alt={`${data.course.title} course cover`}
                fetchPriority="high"
                decoding="async"
                width={1024}
                height={640}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-xs text-muted-foreground">{data.course.code}</span>
              <Badge variant="secondary">{data.course.level}</Badge>
              <Badge variant="outline">{data.course.department}</Badge>
            </div>
            <h1 className="mt-4 text-4xl text-balance-tight">{data.course.title}</h1>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              {data.course.description}
            </p>

            <dl className="mt-8 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
              {[
                { label: "Credits", value: String(data.course.credits) },
                { label: "Duration", value: `${data.course.duration_weeks} weeks` },
                { label: "Seats", value: String(data.course.seats) },
                { label: "Prerequisites", value: data.course.prerequisites },
              ].map((item) => (
                <div key={item.label} className="bg-card p-4">
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                    {item.label}
                  </dt>
                  <dd className="mt-1 text-sm font-medium">{item.value}</dd>
                </div>
              ))}
            </dl>

            <h2 className="mt-12 font-display text-2xl">Scheduled sections</h2>
            {data.classes.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                No sections are scheduled for this course yet.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {data.classes.map((cls) => (
                  <li key={cls.id} className="rounded-lg border border-border bg-card p-5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">
                        {cls.term} · Section {cls.section}
                      </span>
                      <span className="text-muted-foreground">
                        {cls.teachers
                          ? `${cls.teachers.name ? `${cls.teachers.name} — ` : ""}${cls.teachers.designation}, ${cls.teachers.department}`
                          : "Teacher to be announced"}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
                      <span className="inline-flex items-center gap-2">
                        <CalendarDays className="h-4 w-4" /> {cls.schedule || "Schedule pending"}
                      </span>
                      {cls.room && (
                        <span className="inline-flex items-center gap-2">
                          <MapPin className="h-4 w-4" /> {cls.room}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-2">
                        <Users className="h-4 w-4" /> {data.course.seats} seats
                      </span>
                    </div>
                    {role === "student" && (
                      <div className="mt-4">
                        {enrolmentFor(cls.id) ? (
                          <Badge variant="secondary" className="capitalize">
                            Enrolment {enrolmentFor(cls.id)}
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            disabled={enrol.isPending}
                            onClick={() => enrol.mutate(cls.id)}
                          >
                            {enrol.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Request enrolment
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-12 rounded-lg border border-border bg-paper p-8">
              <h2 className="font-display text-2xl">Ready to enrol?</h2>
              <p className="mt-2 max-w-lg text-sm text-muted-foreground">
                {role === "student"
                  ? "Pick a section above to request enrolment. Admissions review each request before the term begins."
                  : "Create a student account to request enrolment. Admissions review each request before the term begins."}
              </p>
              {role === "student" ? (
                <Button asChild className="mt-5" variant="outline">
                  <Link to="/student">Go to my dashboard</Link>
                </Button>
              ) : (
                <Button asChild className="mt-5">
                  <Link to="/auth" search={{ mode: "signup" }}>
                    Apply for this course
                  </Link>
                </Button>
              )}
            </div>
          </article>
        )}
      </div>
    </PublicLayout>
  );
}
