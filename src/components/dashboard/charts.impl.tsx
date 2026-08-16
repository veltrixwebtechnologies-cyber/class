import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Brush,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

export interface BarMetricChartProps {
  data: Array<Record<string, string | number>>;
  xKey: string;
  barKey: string;
  color?: string;
}

export function BarMetricChartImpl({
  data,
  xKey,
  barKey,
  color = "var(--color-chart-1)",
}: BarMetricChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
        <Tooltip />
        <Bar dataKey={barKey} fill={color} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export interface LineTrendChartProps {
  data: Array<Record<string, string | number>>;
  xKey: string;
  lineKey: string;
  color?: string;
}

export function LineTrendChartImpl({
  data,
  xKey,
  lineKey,
  color = "var(--color-chart-1)",
}: LineTrendChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
        <Tooltip />
        <Line type="monotone" dataKey={lineKey} stroke={color} strokeWidth={2} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* ---------- Advanced multi-series visualisation ---------- */

export type AdvancedChartKind =
  "bar" | "stacked" | "line" | "area" | "composed" | "radar" | "pie" | "scatter";

export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
}

export interface AdvancedChartProps {
  kind: AdvancedChartKind;
  data: Array<Record<string, string | number>>;
  xKey: string;
  series: ChartSeries[];
  /** Show a range slider under the chart for large datasets. */
  brush?: boolean;
}

const palette = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
];

const tooltipStyle = {
  contentStyle: {
    background: "var(--color-card)",
    border: "1px solid var(--color-border)",
    borderRadius: 12,
    fontSize: 12,
  },
} as const;

export function AdvancedChartImpl({ kind, data, xKey, series, brush }: AdvancedChartProps) {
  const colored = series.map((s, i) => ({ ...s, color: s.color ?? palette[i % palette.length] }));
  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
      <XAxis dataKey={xKey} tick={{ fontSize: 11 }} interval="preserveStartEnd" />
      <YAxis tick={{ fontSize: 11 }} />
      <Tooltip {...tooltipStyle} />
      <Legend wrapperStyle={{ fontSize: 12 }} />
      {brush && (
        <Brush dataKey={xKey} height={18} travellerWidth={8} stroke="var(--color-primary)" />
      )}
    </>
  );

  if (kind === "pie") {
    const key = colored[0]?.key ?? "";
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip {...tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Pie
            data={data}
            dataKey={key}
            nameKey={xKey}
            innerRadius="45%"
            outerRadius="75%"
            paddingAngle={2}
          >
            {data.map((_, i) => (
              <Cell key={i} fill={palette[i % palette.length]} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    );
  }

  if (kind === "radar") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="72%">
          <PolarGrid stroke="var(--color-border)" />
          <PolarAngleAxis dataKey={xKey} tick={{ fontSize: 11 }} />
          <PolarRadiusAxis tick={{ fontSize: 10 }} />
          <Tooltip {...tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {colored.map((s) => (
            <Radar
              key={s.key}
              name={s.label}
              dataKey={s.key}
              stroke={s.color}
              fill={s.color}
              fillOpacity={0.25}
            />
          ))}
        </RadarChart>
      </ResponsiveContainer>
    );
  }

  if (kind === "scatter") {
    const [x, y] = colored;
    if (!x || !y) return null;
    return (
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis type="number" dataKey={x.key} name={x.label} tick={{ fontSize: 11 }} />
          <YAxis type="number" dataKey={y.key} name={y.label} tick={{ fontSize: 11 }} />
          <ZAxis range={[70, 70]} />
          <Tooltip {...tooltipStyle} cursor={{ strokeDasharray: "3 3" }} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Scatter name={`${x.label} vs ${y.label}`} data={data} fill={y.color} />
        </ScatterChart>
      </ResponsiveContainer>
    );
  }

  if (kind === "line") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          {axes}
          {colored.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              name={s.label}
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              dot={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    );
  }

  if (kind === "area") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            {colored.map((s) => (
              <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.45} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          {axes}
          {colored.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              name={s.label}
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              fill={`url(#grad-${s.key})`}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    );
  }

  if (kind === "composed") {
    const [first, ...rest] = colored;
    return (
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data}>
          {axes}
          {first && (
            <Bar
              key={first.key}
              name={first.label}
              dataKey={first.key}
              fill={first.color}
              radius={[4, 4, 0, 0]}
            />
          )}
          {rest.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              name={s.label}
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              dot={false}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        {axes}
        {colored.map((s) =>
          kind === "stacked" ? (
            <Bar key={s.key} name={s.label} dataKey={s.key} fill={s.color} stackId="a" />
          ) : (
            <Bar key={s.key} name={s.label} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} />
          ),
        )}
      </BarChart>
    </ResponsiveContainer>
  );
}
