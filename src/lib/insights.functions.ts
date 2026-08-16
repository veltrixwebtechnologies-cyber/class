/** Student AI insights server functions. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const inputSchema = z.object({
  studentId: z.string().uuid().optional(),
  /** Bypass the cache window. Administrators only; ignored for everyone else. */
  force: z.boolean().optional(),
});

const batchSchema = z.object({
  /** Refresh every student, ignoring how recent the cached analysis is. */
  force: z.boolean().optional(),
  maxAgeHours: z
    .number()
    .int()
    .min(1)
    .max(24 * 30)
    .optional(),
});

/** Minimum time between regenerations for one student (cost control). */
const MIN_REGENERATE_MS = 6 * 60 * 60 * 1000;

export type InsightRecord = {
  student_id: string;
  weak_subjects: { subject: string; reason: string }[];
  risk_level: "low" | "medium" | "high";
  risk_factors: string[];
  recommendations: string[];
  trend_summary: string;
  generated_at: string;
};

export type InsightResult = {
  cached: boolean;
  /** ISO timestamp before which a new generation is refused. */
  nextRefreshAt: string;
  insight: InsightRecord;
};

export const generateStudentInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => inputSchema.parse(input ?? {}))
  .handler(
    async ({
      data,
      context,
    }: {
      data: z.infer<typeof inputSchema>;
      context?: any;
    }): Promise<InsightResult> => {
      if (!context) throw new Error("Unauthorized: missing context");
      const { supabase, userId } = context as unknown as {
        supabase: import("@supabase/supabase-js").SupabaseClient;
        userId: string;
      };
      const { aggregateStudentData, requestInsight } = await import("@/lib/insights.server");

      let studentId = data.studentId ?? null;
      if (!studentId) {
        const { data: own } = await supabase
          .from("students")
          .select("id")
          .eq("profile_id", userId)
          .maybeSingle();
        studentId = own?.id ?? null;
      }
      if (!studentId) throw new Error("No student record available");

      // RLS guarantees the caller may only read students they are entitled to see.
      const aggregate = await aggregateStudentData(supabase, studentId);
      if (!aggregate) throw new Error("Not permitted to analyse this student");

      const { data: isAdmin } = await supabase.rpc("is_admin");
      const force = Boolean(data.force) && isAdmin === true;

      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: existing } = await supabaseAdmin
        .from("student_insights")
        .select("*")
        .eq("student_id", studentId)
        .maybeSingle();

      if (
        existing &&
        !force &&
        Date.now() - new Date(existing.generated_at).getTime() < MIN_REGENERATE_MS
      ) {
        return {
          cached: true,
          nextRefreshAt: new Date(
            new Date(existing.generated_at).getTime() + MIN_REGENERATE_MS,
          ).toISOString(),
          insight: existing as unknown as InsightRecord,
        };
      }

      const insight = await requestInsight(aggregate);
      const generatedAt = new Date().toISOString();

      const { data: saved, error } = await supabaseAdmin
        .from("student_insights")
        .upsert(
          {
            student_id: studentId,
            weak_subjects: insight.weak_subjects,
            risk_level: insight.risk_level,
            risk_factors: insight.risk_factors,
            recommendations: insight.recommendations,
            trend_summary: insight.trend_summary,
            generated_at: generatedAt,
          },
          { onConflict: "student_id" },
        )
        .select("*")
        .maybeSingle();
      if (error || !saved) throw new Error("Could not store insights");

      return {
        cached: false,
        nextRefreshAt: new Date(Date.parse(generatedAt) + MIN_REGENERATE_MS).toISOString(),
        insight: saved as unknown as InsightRecord,
      };
    },
  );

export type BatchRefreshResult = {
  considered: number;
  regenerated: number;
  skipped: number;
  failed: number;
  errors: string[];
  ranAt: string;
};

/** Admin-only bulk refresh of every student's cached insight. */
export const refreshAllInsights = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => batchSchema.parse(input ?? {}))
  .handler(
    async ({
      data,
      context,
    }: {
      data: z.infer<typeof batchSchema>;
      context?: any;
    }): Promise<BatchRefreshResult> => {
      if (!context) throw new Error("Unauthorized: missing context");
      const ctx = context as unknown as {
        supabase: import("@supabase/supabase-js").SupabaseClient;
      };
      const { data: isAdmin } = await ctx.supabase.rpc("is_admin");
      if (isAdmin !== true) throw new Error("Forbidden");

      const { refreshInsightsBatch } = await import("@/lib/insights-batch.server");
      return refreshInsightsBatch({
        force: data.force ?? false,
        maxAgeHours: data.maxAgeHours ?? 24 * 7,
        limit: 200,
      });
    },
  );
