import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "student" | "teacher" | "admin";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  loading: boolean;
  roles: AppRole[];
  role: AppRole | null;
  fullName: string;
  signOut: () => Promise<void>;
};

// Keep a single context instance across HMR updates so provider/consumer
// modules never end up with two different contexts.
const globalStore = globalThis as typeof globalThis & {
  __meridianAuthContext?: ReturnType<typeof createContext<AuthContextValue | undefined>>;
};

const AuthContext =
  globalStore.__meridianAuthContext ??
  (globalStore.__meridianAuthContext = createContext<AuthContextValue | undefined>(undefined));

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const queryClient = useQueryClient();

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        queryClient.invalidateQueries({ queryKey: ["account"] });
      }
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, [queryClient]);

  const userId = session?.user.id ?? null;

  const { data: account, isLoading: accountLoading } = useQuery({
    queryKey: ["account", userId],
    enabled: !!userId,
    queryFn: async () => {
      const [rolesRes, profileRes] = await Promise.all([
        supabase.from("user_roles").select("role").eq("user_id", userId ?? ""),
        supabase.from("profiles").select("full_name").eq("id", userId ?? "").maybeSingle(),
      ]);
      return {
        roles: (rolesRes.data ?? []).map((r) => r.role as AppRole),
        fullName: profileRes.data?.full_name ?? "",
      };
    },
  });

  const value = useMemo<AuthContextValue>(() => {
    const roles = account?.roles ?? [];
    const role: AppRole | null = roles.includes("admin")
      ? "admin"
      : roles.includes("teacher")
        ? "teacher"
        : roles.includes("student")
          ? "student"
          : null;
    return {
      session,
      user: session?.user ?? null,
      loading: sessionLoading || Boolean(userId && accountLoading),
      roles,
      role,
      fullName: account?.fullName ?? "",
      signOut: async () => {
        await supabase.auth.signOut();
        queryClient.clear();
      },
    };
  }, [session, sessionLoading, accountLoading, account, queryClient, userId]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function dashboardPathFor(role: AppRole | null) {
  if (role === "admin") return "/admin";
  if (role === "teacher") return "/teacher";
  return "/student";
}
