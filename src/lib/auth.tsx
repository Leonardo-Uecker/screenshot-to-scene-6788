import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";

export type MyProfile = { id: string; username: string; display_name: string | null; avatar_url: string | null; bio: string };

type AuthValue = {
  user: User | null;
  ready: boolean;
  profile: MyProfile | null;
  isAdmin: boolean;
  isStaff: boolean;
};

const AuthContext = createContext<AuthValue>({ user: null, ready: false, profile: null, isAdmin: false, isStaff: false });

/** The single place that listens to sign-in / sign-out. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setUser(data.session?.user ?? null);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED" && event !== "PASSWORD_RECOVERY") return;
      setUser(session?.user ?? null);
      setReady(true);
      if (event === "PASSWORD_RECOVERY") return;
      router.invalidate();
      if (event === "SIGNED_IN") {
        // After Google sign-in the visitor lands on the home page; send them back to where they were going.
        const back = window.sessionStorage.getItem("gtavi-wiki-return");
        if (back) {
          window.sessionStorage.removeItem("gtavi-wiki-return");
          if (back.startsWith("/") && !back.startsWith("//")) void router.navigate({ href: back, replace: true });
        }
      }
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries({ queryKey: ["me"] });
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [router, queryClient]);

  const uid = user?.id ?? null;
  const me = useQuery({
    queryKey: ["me", "account", uid],
    enabled: !!uid,
    queryFn: async () => {
      const [profile, roles] = await Promise.all([
        supabase.from("profiles").select("id, username, display_name, avatar_url, bio").eq("id", uid!).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", uid!),
      ]);
      if (profile.error) throw profile.error;
      return { profile: profile.data as MyProfile | null, roles: (roles.data ?? []).map((r) => r.role) };
    },
  });

  const value = useMemo<AuthValue>(() => {
    const roles = uid ? (me.data?.roles ?? []) : [];
    return {
      user,
      ready,
      profile: uid ? (me.data?.profile ?? null) : null,
      isAdmin: roles.includes("admin"),
      isStaff: roles.includes("admin") || roles.includes("moderator"),
    };
  }, [user, ready, uid, me.data]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.removeQueries({ queryKey: ["me"] });
    await supabase.auth.signOut();
    router.navigate({ to: "/", replace: true });
  };
}
