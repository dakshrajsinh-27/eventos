import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth, ROLE_HOME } from "@/contexts/AuthContext";
import { LoadingScreen } from "@/components/common/misc";
import { Button } from "@/components/ui/button";
import type { RoleName } from "@/types/database";

/** Route guard. UI convenience only – the database enforces access with RLS. */
export function RequireRole({ role, loginPath = "/login" }: { role: RoleName; loginPath?: string }) {
  const { session, profile, loading, profileReady, signOut } = useAuth();
  const location = useLocation();

  if (loading) return <LoadingScreen label="Checking your session…" />;
  if (!session) return <Navigate to={loginPath} replace state={{ from: location.pathname }} />;
  if (!profile && !profileReady) return <LoadingScreen label="Loading your profile…" />;
  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <ShieldAlert className="h-12 w-12 text-amber-500" />
        <h1 className="text-xl font-bold text-navy">Account not set up</h1>
        <p className="max-w-md text-sm text-slate-500">This sign-in is not linked to a TechManjari role. Contact the TPO office.</p>
        <Button onClick={() => void signOut()}>Sign out</Button>
      </div>
    );
  }
  if (!profile.is_active || profile.role !== role) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <ShieldAlert className="h-12 w-12 text-amber-500" />
        <h1 className="text-xl font-bold text-navy">Access restricted</h1>
        <p className="max-w-md text-sm text-slate-500">Your account doesn't have permission to open this portal.</p>
        <Button asChild><Link to={ROLE_HOME[profile.role] ?? "/"}>Go to my portal</Link></Button>
      </div>
    );
  }
  if (profile.must_change_password && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}
