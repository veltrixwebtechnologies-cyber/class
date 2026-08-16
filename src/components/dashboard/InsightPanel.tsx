import { Sparkles, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { InsightRecord } from "@/lib/insights.functions";

export function riskVariant(level: string) {
  return level === "high" ? "destructive" : level === "medium" ? "secondary" : "outline";
}

type Props = {
  title: string;
  subtitle?: string;
  insight: InsightRecord | null;
  pending?: boolean;
  onGenerate: () => void;
  /** Shown when the last call returned the cached record instead of a fresh analysis. */
  cachedNote?: string | null;
  actionLabel?: string;
};

/** Renders one student's cached AI analysis with an on-demand regeneration control. */
export function InsightPanel({
  title,
  subtitle,
  insight,
  pending,
  onGenerate,
  cachedNote,
  actionLabel = "Regenerate",
}: Props) {
  const weak = (insight?.weak_subjects ?? []) as { subject: string; reason: string }[];
  const factors = (insight?.risk_factors ?? []) as string[];
  const recommendations = (insight?.recommendations ?? []) as string[];

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          {insight && (
            <Badge variant={riskVariant(insight.risk_level)}>Risk: {insight.risk_level}</Badge>
          )}
          <Button size="sm" variant="outline" disabled={pending} onClick={onGenerate}>
            {pending ? (
              <>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" /> Analysing…
              </>
            ) : (
              <>
                <Sparkles className="mr-1.5 h-3.5 w-3.5" /> {insight ? actionLabel : "Generate"}
              </>
            )}
          </Button>
        </div>
      </div>

      {!insight ? (
        <p className="mt-4 text-sm text-muted-foreground">
          No analysis stored yet. Generate one from this student's attendance, coursework and
          examination record.
        </p>
      ) : (
        <>
          <p className="mt-4 text-sm leading-relaxed">{insight.trend_summary}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <InsightList
              heading="Weak areas"
              items={weak.map((w) => `${w.subject} — ${w.reason}`)}
              empty="None identified"
            />
            <InsightList heading="Risk factors" items={factors} empty="None recorded" />
            <InsightList heading="Recommendations" items={recommendations} empty="None yet" />
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Cached analysis, updated {new Date(insight.generated_at).toLocaleString()}.
            {cachedNote ? ` ${cachedNote}` : ""}
          </p>
        </>
      )}
    </div>
  );
}

function InsightList({
  heading,
  items,
  empty,
}: {
  heading: string;
  items: string[];
  empty: string;
}) {
  return (
    <div>
      <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {heading}
      </h4>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1.5 text-sm">
          {items.map((item, i) => (
            <li key={i} className="leading-snug">
              · {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
