import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { GraduationCap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

import { useAuth, dashboardPathFor } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StudentLottie } from "@/components/common/StudentLottie";

const searchSchema = z.object({
  mode: z.enum(["signin", "signup"]).optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Portal sign in — Meridian Institute" },
      {
        name: "description",
        content:
          "Sign in or create an account to access the Meridian Institute academic portal for students, faculty and administrators.",
      },
      { property: "og:title", content: "Portal sign in — Meridian Institute" },
      {
        property: "og:description",
        content: "Access the Meridian Institute academic portal.",
      },
    ],
  }),
  component: AuthPage,
});

const credentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(255),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user, role, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">(search.mode ?? "signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      navigate({ to: dashboardPathFor(role) });
    }
  }, [loading, user, role, navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = credentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details");
      return;
    }
    if (mode === "signup" && fullName.trim().length < 2) {
      setError("Please enter your full name");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error: signUpError } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            emailRedirectTo: `${window.location.origin}/student`,
            data: { full_name: fullName.trim() },
          },
        });
        if (signUpError) throw signUpError;
        toast.success("Account created. Check your inbox if confirmation is required.");
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (signInError) throw signInError;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    setBusy(true);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (oauthError) {
      setBusy(false);
      toast.error("Google sign-in failed. Please try again.");
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-background">
      {/* Brand panel */}
      <div className="auth-hero relative hidden w-1/2 flex-col justify-between overflow-hidden p-12 text-primary-foreground lg:flex">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary-foreground/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-16 -left-16 h-72 w-72 rounded-full bg-primary-foreground/10 blur-2xl"
        />

        <Link to="/" className="relative z-10 flex items-center gap-3">
          <span className="rounded-xl border border-primary-foreground/25 bg-primary-foreground/15 p-2 backdrop-blur-md">
            <GraduationCap className="h-6 w-6" />
          </span>
          <span className="font-display text-xl tracking-tight">Meridian Institute</span>
        </Link>

        <div className="relative z-10 flex max-w-lg items-center gap-6">
          <div>
            <h1 className="font-display text-5xl text-balance-tight">
              One record.
              <br />
              Every stage of your studies.
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-primary-foreground/85">
              Coursework, attendance, results and guidance — kept together and kept accurate for
              your academic journey.
            </p>
          </div>
          <StudentLottie className="hidden h-48 w-48 shrink-0 xl:block" />
        </div>

        <p className="relative z-10 text-xs font-medium uppercase tracking-wide text-primary-foreground/60">
          Access is governed by institutional policy and audited.
        </p>
      </div>

      {/* Auth panel */}
      <div className="flex w-full items-center justify-center p-6 sm:p-12 lg:w-1/2">
        <div className="hero-in w-full max-w-md">
          <Link to="/" className="mb-10 flex items-center gap-3 lg:hidden">
            <span className="rounded-xl bg-primary p-2 text-primary-foreground">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="font-display text-xl">Meridian Institute</span>
          </Link>

          <div className="auth-glass rounded-3xl border border-border/70 p-7 shadow-xl shadow-primary/5 sm:p-8">
            <h2 className="font-display text-3xl">
              {mode === "signup" ? "Create your account" : "Log in"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {mode === "signup"
                ? "Fill in the three boxes below, then press Create account. New accounts start as students."
                : "Type the email and password you signed up with, then press Log in."}
            </p>

            <form onSubmit={onSubmit} className="mt-8 space-y-5">
              {mode === "signup" && (
                <div className="space-y-1.5">
                  <Label htmlFor="fullName" className="ml-1 text-[13px] font-semibold">
                    Full name
                  </Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    maxLength={100}
                    placeholder="Your name"
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-12 rounded-2xl bg-card px-4"
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="email" className="ml-1 text-[13px] font-semibold">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  maxLength={255}
                  placeholder="name@institute.edu"
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-12 rounded-2xl bg-card px-4"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="ml-1 text-[13px] font-semibold">
                  Password
                </Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  placeholder="••••••••"
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 rounded-2xl bg-card px-4"
                />
                <p className="ml-1 text-xs text-muted-foreground">
                  Use at least 8 letters or numbers.
                </p>
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button
                type="submit"
                disabled={busy}
                className="h-12 w-full rounded-2xl text-base shadow-lg shadow-primary/20 transition-all active:scale-[0.98]"
              >
                {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Log in"}
              </Button>
            </form>

            <div className="my-6 flex items-center gap-4 text-xs font-medium uppercase tracking-widest text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> or{" "}
              <span className="h-px flex-1 bg-border" />
            </div>

            <Button
              variant="outline"
              onClick={onGoogle}
              disabled={busy}
              className="h-12 w-full gap-3 rounded-2xl bg-card text-base transition-all active:scale-[0.98]"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continue with Google
            </Button>
          </div>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {mode === "signup" ? "Already registered?" : "Need an account?"}{" "}
            <button
              type="button"
              className="font-semibold text-primary underline-offset-4 hover:underline"
              onClick={() => {
                setMode(mode === "signup" ? "signin" : "signup");
                setError(null);
              }}
            >
              {mode === "signup" ? "Sign in" : "Create one"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
