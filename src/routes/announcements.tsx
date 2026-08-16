import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Pin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PublicLayout } from "@/components/site/PublicLayout";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/announcements")({
  head: () => ({
    meta: [
      { title: "Announcements — Meridian Institute" },
      {
        name: "description",
        content:
          "Enrolment deadlines, campus notices and academic updates published by Meridian Institute.",
      },
      { property: "og:title", content: "Announcements — Meridian Institute" },
      {
        property: "og:description",
        content:
          "Enrolment deadlines, campus notices and academic updates from Meridian Institute.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnnouncementsPage,
});

export function useAnnouncements(limit?: number) {
  return useQuery({
    queryKey: ["announcements", limit ?? "all"],
    queryFn: async () => {
      let query = supabase
        .from("announcements")
        .select("id, title, body, category, pinned, published_at")
        .eq("is_published", true)
        .order("pinned", { ascending: false })
        .order("published_at", { ascending: false });
      if (limit) query = query.limit(limit);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
  });
}

function AnnouncementsPage() {
  const { data, isLoading } = useAnnouncements();

  return (
    <PublicLayout>
      <div className="mx-auto w-full max-w-3xl px-5 py-16">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Notice board</p>
        <h1 className="mt-3 text-4xl text-balance-tight">School news</h1>
        <p className="mt-4 text-muted-foreground">
          Important dates, reminders and updates from the school. The newest notes are at the top,
          and pinned ones are extra important.
        </p>

        <div className="mt-10 space-y-4">
          {isLoading
            ? Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-lg" />
              ))
            : (data ?? []).map((item) => (
                <article key={item.id} className="rounded-lg border border-border bg-card p-6">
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
                  <h2 className="mt-3 font-display text-2xl">{item.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
                </article>
              ))}
          {!isLoading && (data ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">No announcements right now.</p>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
