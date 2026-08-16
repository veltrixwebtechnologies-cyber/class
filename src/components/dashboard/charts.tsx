import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Skeleton } from "@/components/ui/skeleton";
import type { AdvancedChartProps, BarMetricChartProps, LineTrendChartProps } from "./charts.impl";

const LazyBar = lazy(() =>
  import("./charts.impl").then((m) => ({ default: m.BarMetricChartImpl })),
);
const LazyLine = lazy(() =>
  import("./charts.impl").then((m) => ({ default: m.LineTrendChartImpl })),
);
const LazyAdvanced = lazy(() =>
  import("./charts.impl").then((m) => ({ default: m.AdvancedChartImpl })),
);

export function AdvancedChart(props: AdvancedChartProps) {
  return (
    <ClientOnly fallback={<Skeleton className="h-full w-full rounded-md" />}>
      <Suspense fallback={<Skeleton className="h-full w-full rounded-md" />}>
        <LazyAdvanced {...props} />
      </Suspense>
    </ClientOnly>
  );
}

const fallback = <Skeleton className="h-full w-full rounded-md" />;

export function BarMetricChart(props: BarMetricChartProps) {
  return (
    <ClientOnly fallback={fallback}>
      <Suspense fallback={fallback}>
        <LazyBar {...props} />
      </Suspense>
    </ClientOnly>
  );
}

export function LineTrendChart(props: LineTrendChartProps) {
  return (
    <ClientOnly fallback={fallback}>
      <Suspense fallback={fallback}>
        <LazyLine {...props} />
      </Suspense>
    </ClientOnly>
  );
}
