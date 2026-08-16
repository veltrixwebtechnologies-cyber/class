import { createFileRoute } from "@tanstack/react-router";

/**
 * Weekly insight refresh, invoked by the scheduled job.
 * Authenticated with the private INSIGHTS_REFRESH_SECRET in the `x-refresh-secret` header.
 */
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const Route = createFileRoute("/api/public/hooks/refresh-insights")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const provided = request.headers.get("x-refresh-secret") ?? "";
        const expected = process.env["INSIGHTS_REFRESH_SECRET"];
        if (!expected || !safeEqual(provided, expected)) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        const { refreshInsightsBatch } = await import("@/lib/insights-batch.server");
        try {
          const summary = await refreshInsightsBatch({ maxAgeHours: 24 * 7, limit: 100 });

          return new Response(JSON.stringify({ success: true, ...summary }), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err) {
          console.error("weekly insight refresh failed", err);
          return new Response(
            JSON.stringify({
              success: false,
              error: err instanceof Error ? err.message : "Unknown error",
            }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }
      },
    },
  },
});
