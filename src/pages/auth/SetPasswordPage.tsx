import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { AlertTriangle, KeyRound, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { FieldError, LoadingScreen } from "@/components/common/misc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_HOME, useAuth } from "@/contexts/AuthContext";
import { activateNeonToken } from "@/lib/neonClient";
import { rpc, supabase } from "@/lib/supabase";
import { passwordSchema } from "@/lib/validation";
import { errorMessage } from "@/lib/utils";

/** Used for account activation (/activate), password reset (/reset-password), and mandatory first-login change (/change-password). */
export default function SetPasswordPage({ mode }: { mode: "activate" | "reset" | "first-login" }) {
  const { session, profile, refreshProfile, loading } = useAuth();
  const navigate = useNavigate();
  const [waited, setWaited] = useState(false);
  const [urlToken] = useState(() => new URLSearchParams(window.location.search).get("token"));
  const [linkError] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get("error_description"));
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) });

  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500);
    return () => clearTimeout(t);
  }, []);

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      if (urlToken) {
        const user = await activateNeonToken(urlToken, password);
        toast.success(mode === "activate" ? "Account activated! Welcome to TechManjari." : "Password updated");
        navigate(user.role ? ROLE_HOME[user.role] : "/", { replace: true });
        return;
      }
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      await rpc("mark_account_activated");
      await refreshProfile();
      toast.success(
        mode === "activate"
          ? "Account activated! Welcome to TechManjari."
          : mode === "first-login"
            ? "Password updated! Redirecting to your portal…"
            : "Password updated",
      );
      const { data } = await supabase.from("users").select("roles(name)").eq("id", session!.user.id).maybeSingle();
      const role = (data as unknown as { roles: { name: keyof typeof ROLE_HOME } } | null)?.roles?.name;
      navigate(role ? ROLE_HOME[role] : "/", { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  if (mode === "first-login" && !loading && !session) {
    return <Navigate to="/login" replace />;
  }

  if (!urlToken && (loading || (!session && !waited && !linkError))) return <LoadingScreen label="Verifying your secure link…" />;

  const title = mode === "activate"
    ? "Activate your account"
    : mode === "first-login"
      ? (profile?.must_change_password ? "Change your temporary password" : "Change your password")
      : "Set a new password";

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md p-8">
        <Logo />
        {!session && !urlToken ? (
          <div className="mt-8 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <h1 className="mt-3 text-xl font-bold text-navy">Link invalid or expired</h1>
            <p className="mt-2 text-sm text-slate-500">{linkError ?? "This secure link has already been used or has expired."} Request a new one using “Forgot password” on your portal's login page, or ask the TPO to resend your invite.</p>
            <div className="mt-6 flex flex-col gap-2">
              <Button asChild variant="outline"><Link to="/team/login">Team login</Link></Button>
              <Button asChild variant="outline"><Link to="/mentor/login">Mentor login</Link></Button>
            </div>
          </div>
        ) : (
          <>
            <span className="mt-8 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              {mode === "activate" ? <ShieldCheck className="h-6 w-6" /> : <KeyRound className="h-6 w-6" />}
            </span>
            <h1 className="mt-4 text-2xl font-bold text-navy">{title}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {profile ? <>Signed in as <b>{profile.email}</b>. </> : null}
              {mode === "first-login" ? "For security, you must set a personal password before entering your portal." : "Choose a strong password you haven't used elsewhere."}
            </p>
            <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <Label htmlFor="password">New password</Label>
                <Input id="password" type="password" autoComplete="new-password" {...register("password")} aria-invalid={!!errors.password} className="mt-1.5" />
                <FieldError message={errors.password?.message} />
              </div>
              <div>
                <Label htmlFor="confirm">Confirm password</Label>
                <Input id="confirm" type="password" autoComplete="new-password" {...register("confirm")} aria-invalid={!!errors.confirm} className="mt-1.5" />
                <FieldError message={errors.confirm?.message} />
              </div>
              <p className="text-xs text-slate-400">Minimum 8 characters with uppercase, lowercase and a number.</p>
              <Button type="submit" className="w-full" size="lg" loading={isSubmitting}>{mode === "activate" ? "Activate account" : "Update password"}</Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
