import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export type AttendanceDay = {
  date: string;
  status: "present" | "absent" | "late";
  label?: string;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const TONE: Record<AttendanceDay["status"], string> = {
  present: "bg-chart-2/20 text-foreground border-chart-2/50",
  late: "bg-chart-4/25 text-foreground border-chart-4/60",
  absent: "bg-destructive/15 text-destructive border-destructive/40",
};

/** Month grid of a student's marked sessions. Days with several sessions show the worst status. */
export function AttendanceCalendar({ days }: { days: AttendanceDay[] }) {
  const latest = days.length
    ? days.reduce((a, b) => (a.date > b.date ? a : b)).date
    : new Date().toISOString().slice(0, 10);
  const [cursor, setCursor] = useState(() => {
    const d = new Date(latest);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const byDate = useMemo(() => {
    const map = new Map<string, AttendanceDay[]>();
    for (const d of days) {
      const list = map.get(d.date) ?? [];
      list.push(d);
      map.set(d.date, list);
    }
    return map;
  }, [days]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = (first.getDay() + 6) % 7; // Monday-first

  const cells: (number | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const monthKeyPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthRows = days.filter((d) => d.date.startsWith(monthKeyPrefix));
  const presentCount = monthRows.filter((d) => d.status !== "absent").length;

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg">
          {first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </h3>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Previous month"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Next month"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <p className="mt-1 text-xs text-muted-foreground">
        {monthRows.length
          ? `${presentCount}/${monthRows.length} sessions attended this month`
          : "No sessions marked this month"}
      </p>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] text-muted-foreground">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
        {cells.map((day, i) => {
          if (day === null) return <div key={`empty-${i}`} />;
          const key = `${monthKeyPrefix}-${String(day).padStart(2, "0")}`;
          const entries = byDate.get(key) ?? [];
          const status = entries.some((e) => e.status === "absent")
            ? "absent"
            : entries.some((e) => e.status === "late")
              ? "late"
              : entries.length
                ? "present"
                : null;
          return (
            <div
              key={key}
              title={
                entries.length
                  ? entries.map((e) => `${e.label ?? "Session"}: ${e.status}`).join("\n")
                  : undefined
              }
              className={`aspect-square rounded-md border text-xs leading-none flex flex-col items-center justify-center gap-0.5 ${
                status ? TONE[status] : "border-transparent text-muted-foreground/70"
              }`}
            >
              <span>{day}</span>
              {entries.length > 1 && <span className="text-[9px]">{entries.length}</span>}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        {(["present", "late", "absent"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className={`h-3 w-3 rounded-sm border ${TONE[s]}`} />
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}
