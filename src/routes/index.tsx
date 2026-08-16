import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, LineChart, Pin, ShieldCheck, Sparkles, Users } from "lucide-react";
import { useAnnouncements } from "@/routes/announcements";
import { useFaculty } from "@/routes/faculty";
import heroImage from "@/assets/campus-hero.jpg";
import { StudentLottie } from "@/components/common/StudentLottie";

import { courseImage } from "@/lib/course-images";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal, useParallax } from "@/components/site/Reveal";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Meridian Institute — Academic Portal" },
      {
        name: "description",
        content:
          "Meridian Institute: a small independent college with published syllabi, continuous assessment and an academic portal for students, faculty and administration.",
      },
      { property: "og:title", content: "Meridian Institute — Academic Portal" },
      {
        property: "og:description",
        content:
          "Meridian Institute: a small independent college with published syllabi, continuous assessment and an academic portal for students, faculty and administration.",
      },
    ],
  }),
  component: HomePage,
});

const highlights = [
  {
    icon: BookOpen,
    title: "Small cohorts",
    body: "Every section is capped so teaching stays conversational and assessment stays personal.",
  },
  {
    icon: LineChart,
    title: "Continuous assessment",
    body: "Attendance, coursework and examinations are recorded in one place and visible to students.",
  },
  {
    icon: Sparkles,
    title: "Academic intelligence",
    body: "Guidance drawn from a student's own record — weak areas, risk flags and study recommendations.",
  },
  {
    icon: ShieldCheck,
    title: "Records you can trust",
    body: "Grade and attendance changes are audited, and access is enforced at the database level.",
  },
];

const studyTips = [
  {
    title: "Read the rubric first",
    body: "Marks cluster around explicit criteria. Skim the assignment rubric before you start writing, not after.",
  },
  {
    title: "Space your revision",
    body: "Three short sessions across a week beat one long night. Retrieval beats re-reading every time.",
  },
  {
    title: "Attend the weak subject",
    body: "Attendance below 75% is the single strongest predictor of a failed module in our own records.",
  },
  {
    title: "Act on feedback within a week",
    body: "Tutor feedback is most useful while the work is fresh — apply it to the next submission immediately.",
  },
];

function HomePage() {
  const { data: featured, isLoading } = useQuery({
    queryKey: ["featured-courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, code, title, description, department, credits")
        .eq("is_published", true)
        .order("code")
        .limit(3);
      if (error) throw error;
      return data;
    },
  });

  const { data: announcements, isLoading: announcementsLoading } = useAnnouncements(3);
  const { data: faculty, isLoading: facultyLoading } = useFaculty(4);
  const heroRef = useParallax(0.08);

  return (
    <PublicLayout>
      <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-16 lg:grid-cols-2 lg:py-24">
        <div>
          <p className="hero-in text-xs uppercase tracking-[0.22em] text-muted-foreground">
            Established 1974
          </p>
          <h1 className="hero-in mt-4 text-5xl text-balance-tight sm:text-6xl">
            An institute built around the student record.
          </h1>
          <p
            className="hero-in mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground"
            style={{ animationDelay: "160ms" }}
          >
            Meridian teaches science, business and the humanities in small cohorts — and gives every
            student, tutor and administrator one honest view of academic progress.
          </p>
          <div
            className="hero-in mt-8 flex flex-wrap items-center gap-3"
            style={{ animationDelay: "260ms" }}
          >
            <Button asChild size="lg">
              <Link to="/courses">
                Browse courses <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/auth">Portal sign in</Link>
            </Button>
            <StudentLottie className="ml-auto h-32 w-32 sm:h-40 sm:w-40" />
          </div>
        </div>
        <div
          className="hero-in overflow-hidden rounded-xl border border-border"
          style={{ animationDelay: "120ms" }}
        >
          <img
            ref={heroRef as never}
            src={heroImage}
            alt="Students studying at long wooden tables in a sunlit college courtyard"
            width={1600}
            height={1008}
            fetchPriority="high"
            decoding="async"
            className="hero-media h-[112%] w-full scale-105 object-cover"
          />
        </div>

      </section>

      <section className="border-y border-border bg-paper">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-16 sm:grid-cols-2 lg:grid-cols-4">
          {highlights.map((item, i) => (
            <Reveal key={item.title} delay={i * 90}>
              <item.icon className="h-5 w-5 text-primary" />
              <h2 className="mt-4 font-display text-lg">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-16">
        <Reveal className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl">Featured courses</h2>
            <p className="mt-2 text-muted-foreground">A sample of what runs this autumn.</p>
          </div>
          <Link
            to="/courses"
            className="hidden shrink-0 text-sm text-primary hover:underline sm:block"
          >
            See the full catalogue
          </Link>
        </Reveal>

        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {isLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-48 w-full rounded-lg" />
              ))
            : (featured ?? []).map((course, i) => (
                <Reveal key={course.id} delay={i * 110} variant="blur">
                  <Link
                    to="/courses/$courseId"
                    params={{ courseId: course.id }}
                    className="lift group block h-full overflow-hidden rounded-lg border border-border bg-card hover:border-primary/50"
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
                    <div className="p-6">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-muted-foreground">
                          {course.code}
                        </span>
                        <Badge variant="secondary">{course.credits} cr</Badge>
                      </div>
                      <h3 className="mt-3 font-display text-xl group-hover:text-primary">
                        {course.title}
                      </h3>
                      <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                        {course.description}
                      </p>
                    </div>
                  </Link>
                </Reveal>
              ))}
        </div>
      </section>

      <section className="border-y border-border bg-paper">
        <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[1.1fr_1fr]">
          <Reveal>
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-3xl">Announcements</h2>
              <Link to="/announcements" className="text-sm text-primary hover:underline">
                All notices
              </Link>
            </div>
            <div className="mt-6 space-y-3">
              {announcementsLoading
                ? Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-20 w-full rounded-lg" />
                  ))
                : (announcements ?? []).map((item) => (
                    <Link
                      key={item.id}
                      to="/announcements"
                      className="lift block rounded-lg border border-border bg-card p-5 hover:border-primary/50"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{item.category}</Badge>
                        {item.pinned && (
                          <span className="inline-flex items-center gap-1 text-xs text-primary">
                            <Pin className="h-3 w-3" /> Pinned
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {new Date(item.published_at).toLocaleDateString()}
                        </span>
                      </div>
                      <h3 className="mt-2 font-display text-lg">{item.title}</h3>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{item.body}</p>
                    </Link>
                  ))}
            </div>
          </Reveal>

          <Reveal delay={140}>
            <div className="flex items-end justify-between gap-4">
              <h2 className="font-display text-3xl">Top teachers</h2>
              <Link to="/faculty" className="text-sm text-primary hover:underline">
                Full faculty
              </Link>
            </div>
            <div className="mt-6 space-y-3">
              {facultyLoading
                ? Array.from({ length: 3 }).map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full rounded-lg" />
                  ))
                : (faculty ?? []).map((person) => (
                    <div
                      key={person.id}
                      className="lift flex items-center gap-3 rounded-lg border border-border bg-card p-4"
                    >
                      <Users className="h-4 w-4 shrink-0 text-primary" />
                      <div>
                        <p className="font-display text-lg leading-tight">
                          {person.full_name || "Faculty member"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {person.designation} · {person.department}
                        </p>
                      </div>
                    </div>
                  ))}
              {!facultyLoading && (faculty ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Faculty profiles coming soon.</p>
              )}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-16">
        <Reveal className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <h2 className="font-display text-3xl">AI study tips</h2>
        </Reveal>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          The same academic intelligence that writes personal reports inside the portal — a few of
          the habits it recommends most often.
        </p>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {studyTips.map((tip, i) => (
            <Reveal
              key={tip.title}
              delay={i * 90}
              variant="scale"
              className="lift rounded-lg border border-border bg-card p-6"
            >
              <h3 className="font-display text-lg">{tip.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{tip.body}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 pb-8">
        <Reveal
          variant="scale"
          className="rounded-xl border border-border bg-primary px-8 py-14 text-center"
        >
          <h2 className="font-display text-3xl text-primary-foreground">
            Applications for Autumn 2026 are open
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-primary-foreground/80">
            Create a portal account, choose your sections and track your application through to
            enrolment.
          </p>
          <Button asChild size="lg" variant="secondary" className="mt-7">
            <Link to="/auth" search={{ mode: "signup" }}>
              Start an application
            </Link>
          </Button>
        </Reveal>
      </section>
    </PublicLayout>
  );
}
