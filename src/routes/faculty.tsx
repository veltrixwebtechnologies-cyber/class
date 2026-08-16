import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/faculty")({
  head: () => ({
    meta: [
      { title: "Faculty — Meridian Institute" },
      {
        name: "description",
        content:
          "Meet the tutors and professors teaching science, business and the humanities at Meridian Institute.",
      },
      { property: "og:title", content: "Faculty — Meridian Institute" },
      {
        property: "og:description",
        content: "The tutors and professors teaching at Meridian Institute.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: FacultyPage,
});

export function useFaculty(limit?: number) {
  return useQuery({
    queryKey: ["faculty"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_faculty");
      if (error) throw error;
      return data ?? [];
    },
    select: (rows) => (limit ? rows.slice(0, limit) : rows),
  });
}

function initials(name: string) {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "MI"
  );
}

function FacultyPage() {
  const { data, isLoading } = useFaculty();

  return (
    <PublicLayout>
      <div className="mx-auto w-full max-w-6xl px-5 py-16">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">People</p>
        <h1 className="mt-3 text-4xl text-balance-tight">Meet our teachers</h1>
        <p className="mt-4 max-w-2xl text-muted-foreground">
          Each class has its own teacher. They mark your work, take attendance and put your grades
          in the portal. Their subject and email are on each card below.
        </p>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-32 w-full rounded-lg" />
              ))
            : (data ?? []).map((person) => (
                <div
                  key={person.id}
                  className="flex items-start gap-4 rounded-lg border border-border bg-card p-6"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-base">
                    {initials(person.full_name || "Faculty member")}
                  </div>
                  <div>
                    <h2 className="font-display text-xl">{person.full_name || "Faculty member"}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{person.designation}</p>
                    <Badge variant="secondary" className="mt-3">
                      {person.department}
                    </Badge>
                  </div>
                </div>
              ))}
          {!isLoading && (data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">Faculty profiles are being prepared.</p>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
