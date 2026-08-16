import { Check, CloudOff, Loader2, RotateCcw } from "lucide-react";
import type { AutosaveStatus } from "@/hooks/useAutosave";

type Props = {
  status: AutosaveStatus;
  savedAt?: Date | null;
  restored?: boolean;
  className?: string;
};

/** Small "your work is safe" indicator shown next to autosaving forms. */
export function AutosaveBadge({
  status,
  savedAt,
  restored,
  className = "",
}: Props) {
  const base = `inline-flex items-center gap-1.5 text-xs text-muted-foreground ${className}`;

  if (status === "saving")
    return (
      <span className={base}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
      </span>
    );

  if (status === "error")
    return (
      <span className={`${base} text-destructive`}>
        <CloudOff className="h-3.5 w-3.5" /> Could not save your draft
      </span>
    );

  if (status === "saved")
    return (
      <span className={base}>
        {restored && !savedAt ? (
          <>
            <RotateCcw className="h-3.5 w-3.5" /> We brought back your unfinished
            draft
          </>
        ) : (
          <>
            <Check className="h-3.5 w-3.5" /> Saved automatically
            {savedAt
              ? ` at ${savedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
              : ""}
          </>
        )}
      </span>
    );

  return <span className={base}>Your typing is saved automatically</span>;
}
