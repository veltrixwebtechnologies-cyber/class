import { useMemo, useState } from "react";
import { Download, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toCsv } from "@/lib/csv";
import { AdvancedChart } from "./charts";
import type { AdvancedChartKind, ChartSeries } from "./charts.impl";

const kindLabels: Record<AdvancedChartKind, string> = {
  bar: "Bars",
  stacked: "Stacked",
  line: "Lines",
  area: "Area",
  composed: "Mixed",
  radar: "Radar",
  pie: "Donut",
  scatter: "Scatter",
};

export function ChartExplorer({
  title,
  help,
  data,
  xKey,
  xLabel,
  series,
  kinds = ["bar", "line", "area", "composed", "radar", "pie"],
  defaultKind,
  height = 320,
  fileName = "chart-data.csv",
}: {
  title: string;
  help?: string;
  data: Array<Record<string, string | number>>;
  xKey: string;
  xLabel?: string;
  series: ChartSeries[];
  kinds?: AdvancedChartKind[];
  defaultKind?: AdvancedChartKind;
  height?: number;
  fileName?: string;
}) {
  const [kind, setKind] = useState<AdvancedChartKind>(defaultKind ?? kinds[0] ?? "bar");
  const [showTable, setShowTable] = useState(false);

  const rows = useMemo(
    () =>
      data.map((row) => {
        const out: Record<string, string | number> = { [xLabel ?? xKey]: row[xKey] ?? "" };
        for (const s of series) out[s.label] = row[s.key] ?? 0;
        return out;
      }),
    [data, series, xKey, xLabel],
  );

  function exportCsv() {
    const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium">{title}</h3>
          {help && <p className="mt-1 text-xs text-muted-foreground">{help}</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setShowTable((v) => !v)}>
            <Table2 className="mr-1.5 h-4 w-4" /> {showTable ? "Show chart" : "Show numbers"}
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
            <Download className="mr-1.5 h-4 w-4" /> CSV
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {kinds.map((k) => (
          <Button
            key={k}
            size="sm"
            variant={k === kind ? "default" : "outline"}
            className="rounded-full px-3"
            onClick={() => setKind(k)}
          >
            {kindLabels[k]}
          </Button>
        ))}
      </div>

      {data.length === 0 ? (
        <p className="mt-8 text-sm text-muted-foreground">No data recorded yet.</p>
      ) : showTable ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                {Object.keys(rows[0] ?? {}).map((h) => (
                  <th key={h} className="py-2 pr-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b border-border/60">
                  {Object.values(r).map((v, j) => (
                    <td key={j} className="py-2 pr-4">
                      {String(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4" style={{ height }}>
          <AdvancedChart
            kind={kind}
            data={data}
            xKey={xKey}
            series={series}
            brush={data.length > 12}
          />
        </div>
      )}
    </div>
  );
}
