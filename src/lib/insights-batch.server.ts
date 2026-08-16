import { aggregateStudentData, requestInsight } from "@/lib/insights.server";

export type BatchOptions = {
  /** Regenerate an insight only when the stored one is older than this many hours. */
  maxAgeHours?: number;
  /** Regenerate every student regardless of age. */
  force?: boolean;
  /** Safety cap so one run can never fan out unbounded AI calls. */
  limit?: number;
};

export type BatchSummary = {
  considered: number;
  regenerated: number;
  skipped: number;
  failed: number;
  errors: string[];
  ranAt: string;
};

/**
 * Refresh cached student insights in bulk. Runs with the service-role client, so it must
 * only be reached from a verified cron caller or an authenticated administrator.
 */
export async function refreshInsightsBatch(options: BatchOptions = {}): Promise<BatchSummary> {
  const maxAgeMs = (options.maxAgeHours ?? 24 * 7) * 60 * 60 * 1000;
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const [{ data: students }, { data: cached }] = await Promise.all([
    supabaseAdmin.from("students").select("id").limit(limit),
    supabaseAdmin.from("student_insights").select("student_id, generated_at"),
  ]);

  const lastRun = new Map(
    (cached ?? []).map((row) => [row.student_id as string, Date.parse(row.generated_at as string)]),
  );

  const summary: BatchSummary = {
    considered: students?.length ?? 0,
    regenerated: 0,
    skipped: 0,
    failed: 0,
    errors: [],
    ranAt: new Date().toISOString(),
  };

  for (const student of students ?? []) {
    const previous = lastRun.get(student.id);
    if (!options.force && previous !== undefined && Date.now() - previous < maxAgeMs) {
      summary.skipped += 1;
      continue;
    }

    try {
      const aggregate = await aggregateStudentData(supabaseAdmin, student.id);
      if (!aggregate) {
        summary.skipped += 1;
        continue;
      }
      const insight = await requestInsight(aggregate);
      const { error } = await supabaseAdmin.from("student_insights").upsert(
        {
          student_id: student.id,
          weak_subjects: insight.weak_subjects,
          risk_level: insight.risk_level,
          risk_factors: insight.risk_factors,
          recommendations: insight.recommendations,
          trend_summary: insight.trend_summary,
          generated_at: new Date().toISOString(),
        },
        { onConflict: "student_id" },
      );
      if (error) throw new Error(error.message);
      summary.regenerated += 1;
    } catch (err) {
      summary.failed += 1;
      if (summary.errors.length < 5) {
        summary.errors.push(err instanceof Error ? err.message : "Unknown error");
      }
    }
  }

  return summary;
}
