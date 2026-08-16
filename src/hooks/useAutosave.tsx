import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type AutosaveStatus = "idle" | "saving" | "saved" | "error";

type Options<T> = {
  /** Stable key for this form, e.g. "teacher:homework". */
  formKey: string;
  /** Current form value. */
  value: T;
  /** Called once with a previously saved draft, if one exists. */
  onRestore?: (value: T) => void;
  /** Skip saving (e.g. form untouched or empty). */
  enabled?: boolean;
  /** Milliseconds of quiet time before writing. */
  delay?: number;
};

const localKey = (formKey: string) => `meridian:draft:${formKey}`;

/**
 * Autosaves a form value. Signed-in users get their draft stored in the
 * database (so it follows them across devices); everyone else falls back to
 * this browser's storage.
 */
export function useAutosave<T>({
  formKey,
  value,
  onRestore,
  enabled = true,
  delay = 900,
}: Options<T>) {
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [restored, setRestored] = useState(false);
  const lastSaved = useRef<string | null>(null);
  const restoreRef = useRef(onRestore);
  restoreRef.current = onRestore;
  const loadedRef = useRef(false);

  // Load an existing draft once.
  useEffect(() => {
    let cancelled = false;
    loadedRef.current = false;

    const finish = (raw: string | null) => {
      if (cancelled) return;
      lastSaved.current = raw;
      loadedRef.current = true;
      if (!raw) return;
      try {
        restoreRef.current?.(JSON.parse(raw) as T);
        setRestored(true);
        setStatus("saved");
      } catch {
        /* ignore malformed draft */
      }
    };

    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) {
        finish(
          typeof window === "undefined"
            ? null
            : window.localStorage.getItem(localKey(formKey)),
        );
        return;
      }
      const { data } = await supabase
        .from("form_drafts")
        .select("data")
        .eq("user_id", auth.user.id)
        .eq("form_key", formKey)
        .maybeSingle();
      finish(data ? JSON.stringify(data.data) : null);
    })();

    return () => {
      cancelled = true;
    };
  }, [formKey]);

  const clear = useCallback(async () => {
    lastSaved.current = null;
    setStatus("idle");
    setSavedAt(null);
    setRestored(false);
    if (typeof window !== "undefined")
      window.localStorage.removeItem(localKey(formKey));
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    await supabase
      .from("form_drafts")
      .delete()
      .eq("user_id", auth.user.id)
      .eq("form_key", formKey);
  }, [formKey]);

  // Debounced save.
  useEffect(() => {
    if (!enabled || !loadedRef.current) return;
    const serialised = JSON.stringify(value ?? null);
    if (serialised === lastSaved.current) return;

    const timer = window.setTimeout(() => {
      void (async () => {
        setStatus("saving");
        try {
          const { data: auth } = await supabase.auth.getUser();
          if (auth.user) {
            const { error } = await supabase.from("form_drafts").upsert(
              {
                user_id: auth.user.id,
                form_key: formKey,
                data: JSON.parse(serialised),
              },
              { onConflict: "user_id,form_key" },
            );
            if (error) throw error;
          } else {
            window.localStorage.setItem(localKey(formKey), serialised);
          }
          lastSaved.current = serialised;
          setSavedAt(new Date());
          setStatus("saved");
        } catch {
          setStatus("error");
        }
      })();
    }, delay);

    return () => window.clearTimeout(timer);
  }, [value, enabled, delay, formKey]);

  return { status, savedAt, restored, clear };
}
