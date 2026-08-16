import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PublicLayout } from "@/components/site/PublicLayout";
import { HelpNote } from "@/components/common/HelpNote";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { courseImage } from "@/lib/course-images";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PAGE_SIZE = 6;

export const Route = createFileRoute("/courses/")({
  head: () => ({
    meta: [
      { title: "Courses — Meridian Institute" },
      {
        name: "description",
        content:
          "Browse undergraduate and postgraduate courses at Meridian Institute by department, level and duration.",
      },
      { property: "og:title", content: "Courses — Meridian Institute" },
      {
        property: "og:description",
        content: "Browse undergraduate and postgraduate courses by department and level.",
      },
    ],
  }),
  component: CoursesPage,
});

function CoursesPage() {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [level, setLevel] = useState("all");
  const [page, setPage] = useState(0);
  const { user, role } = useAuth();
  const [requested, setRequested] = useState<string[]>([]);

  const enrol = useMutation({
    mutationFn: async (courseId: string) => {
      const { data: sections, error: sectionError } = await supabase.rpc("list_course_sections", {
        _course_id: courseId,
      });
      if (sectionError) throw sectionError;
      const classId = sections?.[0]?.id;
      if (!classId) throw new Error("No class sections are open for this course yet.");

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
      return courseId;
    },
    onSuccess: (courseId) => {
      setRequested((prev) => [...prev, courseId]);
      toast.success("Enrolment requested — the school will review it soon.");
    },
    onError: (e: Error) => toast.error(e.message || "Could not request enrolment."),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ["public-courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, code, title, description, department, level, credits, duration_weeks, seats")
        .eq("is_published", true)
        .order("code");
      if (error) throw error;
      return data;
    },
  });

  const { data: popular } = useQuery({
    queryKey: ["popular-courses"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_popular_courses", { _limit: 4 });
      if (error) throw error;
      return data ?? [];
    },
  });

  const departments = useMemo(
    () => Array.from(new Set((data ?? []).map((c) => c.department))).sort(),
    [data],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter(
      (c) =>
        (department === "all" || c.department === department) &&
        (level === "all" || c.level === level) &&
        (q === "" ||
          c.title.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)),
    );
  }, [data, query, department, level]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const rows = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  return (
    <PublicLayout>
      <section className="border-b border-border bg-paper">
        <div className="mx-auto w-full max-w-6xl px-5 py-16">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Catalogue</p>
          <h1 className="mt-3 max-w-2xl text-4xl text-balance-tight sm:text-5xl">
            Courses for the 2026 academic year
          </h1>
          <p className="mt-4 max-w-xl text-muted-foreground">
            Every course is taught in small groups, with clear lessons and marks you can follow
            online.
          </p>
          <HelpNote
            className="mt-8 max-w-xl bg-card"
            title="Looking for a course?"
            steps={[
              "Type a word in the search box below, like “science” or “maths”.",
              "Use the drop-downs to show only one subject area or year level.",
              "Click any course card to read what you will learn and how to join.",
            ]}
          />
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-10">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search by title or course code"
              className="pl-9"
              aria-label="Search courses"
            />
          </div>
          <Select
            value={department}
            onValueChange={(v) => {
              setDepartment(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="sm:w-56" aria-label="Filter by department">
              <SelectValue placeholder="Department" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All departments</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={level}
            onValueChange={(v) => {
              setLevel(v);
              setPage(0);
            }}
          >
            <SelectTrigger className="sm:w-44" aria-label="Filter by level">
              <SelectValue placeholder="Level" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All levels</SelectItem>
              <SelectItem value="Undergraduate">Undergraduate</SelectItem>
              <SelectItem value="Postgraduate">Postgraduate</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="mt-5">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Categories</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDepartment("all");
                setPage(0);
              }}
              className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                department === "all"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-primary/50"
              }`}
            >
              All subjects
            </button>
            {departments.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDepartment(d);
                  setPage(0);
                }}
                className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                  department === d
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card hover:border-primary/50"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {popular && popular.length > 0 ? (
          <div className="mt-10 rounded-lg border border-border bg-paper p-6">
            <h2 className="font-display text-xl">Top courses right now</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The courses most learners have joined this year.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {popular.map((c) => (
                <Link
                  key={c.id}
                  to="/courses/$courseId"
                  params={{ courseId: c.id }}
                  className="lift rounded-lg border border-border bg-card p-4"
                >
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    {c.code}
                  </p>
                  <p className="mt-1 font-display text-base leading-snug">{c.title}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {c.department} · {Number(c.learners)} learners
                  </p>
                </Link>
              ))}
            </div>
          </div>
        ) : null}

        {error ? (
          <p className="mt-10 text-sm text-destructive">
            The catalogue could not be loaded. Please refresh and try again.
          </p>
        ) : isLoading ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-52 w-full rounded-lg" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="mt-16 rounded-lg border border-dashed border-border py-16 text-center">
            <h2 className="font-display text-xl">No matching courses</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Try a different search term or clear the filters.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {rows.map((course) => (
                <div
                  key={course.id}
                  className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/50"
                >
                  <Link
                    to="/courses/$courseId"
                    params={{ courseId: course.id }}
                    className="flex flex-1 flex-col"
                  >
                    <div className="aspect-[16/9] w-full overflow-hidden bg-muted">
                      <img
                        src={courseImage(course.code, course.department)}
                        alt={`${course.title} course cover`}
                        loading="lazy"
                        decoding="async"
                        width={1024}
                        height={640}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-muted-foreground">
                          {course.code}
                        </span>
                        <Badge variant="secondary">{course.level}</Badge>
                      </div>
                      <h2 className="mt-3 font-display text-xl leading-snug group-hover:text-primary">
                        {course.title}
                      </h2>
                      <p className="mt-2 line-clamp-3 flex-1 text-sm text-muted-foreground">
                        {course.description}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span>{course.department}</span>
                        <span>{course.credits} credits</span>
                        <span>{course.duration_weeks} weeks</span>
                      </div>
                    </div>
                  </Link>
                  <div className="border-t border-border p-4">
                    {role === "student" ? (
                      requested.includes(course.id) ? (
                        <Badge variant="secondary">Enrolment requested</Badge>
                      ) : (
                        <Button
                          size="sm"
                          className="w-full min-h-11"
                          disabled={enrol.isPending}
                          onClick={() => enrol.mutate(course.id)}
                        >
                          {enrol.isPending && enrol.variables === course.id && (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          )}
                          Join this course
                        </Button>
                      )
                    ) : user ? (
                      <Button asChild size="sm" variant="outline" className="w-full min-h-11">
                        <Link to="/courses/$courseId" params={{ courseId: course.id }}>
                          See details
                        </Link>
                      </Button>
                    ) : (
                      <Button asChild size="sm" className="w-full min-h-11">
                        <Link to="/auth" search={{ mode: "signup" }}>
                          Join this course
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {pageCount > 1 && (
              <div className="mt-10 flex items-center justify-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={current === 0}
                  onClick={() => setPage(current - 1)}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {current + 1} of {pageCount}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={current >= pageCount - 1}
                  onClick={() => setPage(current + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </PublicLayout>
  );
}
