import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { AppUser, RoleName } from "@/types/database";

interface AuthState {
  session: Session | null;
  profile: AppUser | null;
  loading: boolean;
  /** true once the profile for the current session has been fetched */
  profileReady: boolean;
  signIn: (email: string, password: string, expectedRole?: RoleName) => Promise<AppUser>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

async function loadProfile(userId: string): Promise<AppUser | null> {
  const { data, error } = await supabase
    .from("users")
    .select("id, email, full_name, phone, is_active, must_change_password, activated_at, created_at, roles(name)")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return null;
  const { roles, ...rest } = data as unknown as AppUser & { roles: { name: RoleName } | null };
  return { ...rest, must_change_password: Boolean(rest.must_change_password), role: roles?.name ?? ("" as RoleName) };
}

export const ROLE_HOME: Record<RoleName, string> = { tpo: "/tpo", team_leader: "/team", mentor: "/mentor", judge: "/judge" };
export const ROLE_LABEL: Record<RoleName, string> = { tpo: "TPO", team_leader: "Team Leader", mentor: "Mentor", judge: "Judge" };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileReady, setProfileReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session) setProfile(await loadProfile(data.session.user.id));
      setProfileReady(true);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) {
        setProfile(null);
        setProfileReady(true);
        return;
      }
      // defer DB call outside the auth callback (recommended by supabase-js)
      setTimeout(async () => {
        const p = await loadProfile(s.user.id);
        if (mounted) {
          setProfile(p);
          setProfileReady(true);
        }
      }, 0);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string, expectedRole?: RoleName) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message === "Invalid login credentials" ? "Incorrect email or password" : error.message);
    const p = await loadProfile(data.user.id);
    if (!p) {
      await supabase.auth.signOut();
      throw new Error("This account is not registered on TechManjari 2k27");
    }
    if (!p.is_active) {
      await supabase.auth.signOut();
      throw new Error("This account has been deactivated. Contact the TPO office.");
    }
    if (expectedRole && p.role !== expectedRole) {
      await supabase.auth.signOut();
      throw new Error(`This is the ${ROLE_LABEL[expectedRole]} login. Your account is a ${ROLE_LABEL[p.role]} account – use the correct portal.`);
    }
    setProfile(p);
    return p;
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session) setProfile(await loadProfile(session.user.id));
  }, [session]);

  return (
    <AuthContext.Provider value={{ session, profile, loading, profileReady, signIn, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
