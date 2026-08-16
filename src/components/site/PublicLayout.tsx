import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { GraduationCap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, dashboardPathFor } from "@/hooks/useAuth";

const nav = [
  { to: "/", label: "Home" },
  { to: "/courses", label: "Courses" },
  { to: "/faculty", label: "Teachers" },
  { to: "/announcements", label: "News" },
  { to: "/contact", label: "Contact us" },
] as const;

export function PublicLayout({ children }: { children: ReactNode }) {
  const { user, role } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
          <Link to="/" className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-primary" />
            <span className="font-display text-lg tracking-tight">Meridian Institute</span>
          </Link>
          <nav className="hidden items-center gap-2 md:flex">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&.active]:bg-accent [&.active]:text-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Button asChild size="sm" className="min-h-11 rounded-full px-5">
                <Link to={dashboardPathFor(role)}>My dashboard</Link>
              </Button>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="hidden min-h-11 rounded-full px-5 sm:inline-flex"
                >
                  <Link to="/auth">Log in</Link>
                </Button>
                <Button asChild size="sm" className="min-h-11 rounded-full px-5">
                  <Link to="/auth" search={{ mode: "signup" }}>
                    Join us
                  </Link>
                </Button>
              </>
            )}
          </div>
        </div>
        {/* Simple always-visible menu for small screens */}
        <nav className="flex gap-1.5 overflow-x-auto border-t border-border/60 px-4 py-2 md:hidden">
          {nav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="whitespace-nowrap rounded-full bg-muted px-3.5 py-2 text-sm font-medium text-muted-foreground [&.active]:bg-primary [&.active]:text-primary-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-20 border-t border-border bg-paper">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-12 sm:grid-cols-3">
          <div>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-primary" />
              <span className="font-display text-base">Meridian Institute</span>
            </div>
            <p className="mt-3 max-w-xs text-sm text-muted-foreground">
              An independent institute of science, business and the humanities. Established 1974.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Explore</h3>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {nav.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="hover:text-foreground">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/auth" className="hover:text-foreground">
                  Portal sign in
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Campus</h3>
            <p className="mt-3 text-sm text-muted-foreground">
              14 Almond Row, Northgate
              <br />
              admissions@meridian.edu
              <br />
              +44 20 7946 0221
            </p>
          </div>
        </div>
        <div className="border-t border-border py-5 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Meridian Institute. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
