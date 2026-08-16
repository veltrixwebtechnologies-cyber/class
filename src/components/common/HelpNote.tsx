import { Lightbulb } from "lucide-react";

/**
 * Friendly, plain-language "how to use this page" note.
 * Written so anyone — including a child — can follow along.
 */
export function HelpNote({
  title = "How this page works",
  steps,
  className = "",
}: {
  title?: string;
  steps: string[];
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-primary/25 bg-primary/5 p-5 ${className}`}
      role="note"
    >
      <p className="flex items-center gap-2 font-display text-base">
        <Lightbulb className="h-4 w-4 text-primary" aria-hidden />
        {title}
      </p>
      <ol className="mt-3 space-y-2 text-sm leading-relaxed text-foreground/80">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
