import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { GraduationCap, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth, type AppRole } from "@/hooks/useAuth";
import { HelpNote } from "@/components/common/HelpNote";

const roleAccent: Record<AppRole, string> = {
  student: "bg-role-student",
  teacher: "bg-role-teacher",
  admin: "bg-role-admin",
};

const roleLabel: Record<AppRole, string> = {
  student: "Student",
  teacher: "Faculty",
  admin: "Administration",
};

export const friendlyTabsList = "flex flex-wrap h-auto gap-1.5 rounded-2xl p-1.5";
export const friendlyTab = "rounded-xl px-4 py-2.5 text-sm min-h-11 data-[state=active]:shadow-sm";

export function DashboardShell({
  role,
  title,
  subtitle,
  help,
  children,
}: {
  role: AppRole;
  title: string;
  subtitle?: string;
  help?: string[];
  children: ReactNode;
}) {
  const { fullName, user, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <div className={`h-1 w-full ${roleAccent[role]}`} />
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5">
          <Link to="/" className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            <span className="font-display text-base">Meridian Institute</span>
          </Link>
          <div className="flex items-center gap-3">
            <Badge variant="outline">{roleLabel[role]}</Badge>
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {fullName || user?.email}
            </span>
            <Button variant="ghost" size="sm" onClick={() => void signOut()} className="min-h-11">
              <LogOut className="mr-1.5 h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl px-5 py-8">
        <h1 className="font-display text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        {help && help.length > 0 && <HelpNote steps={help} className="mt-6" />}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "warning" | "danger" | "success";
}) {
  const toneClass =
    tone === "danger"
      ? "text-destructive"
      : tone === "warning"
        ? "text-warning"
        : tone === "success"
          ? "text-success"
          : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-2 font-display text-3xl ${toneClass}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border py-14 text-center">
      <p className="font-display text-lg">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
