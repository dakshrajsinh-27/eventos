import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, Award, Database, Eye, EyeOff, GraduationCap, LogIn, RotateCcw, ShieldCheck, Sparkles, Users } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { FieldError } from "@/components/common/misc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_HOME, ROLE_LABEL, useAuth } from "@/contexts/AuthContext";
import { LOCAL_DEFAULT_PASSWORD, LOCAL_DEMO_ACCOUNTS, resetLocalDemoData } from "@/lib/localBackend";
import { getBackendStatus, isSupabaseConfigured, supabase, type BackendMode } from "@/lib/supabase";
import { errorMessage } from "@/lib/utils";
import type { RoleName } from "@/types/database";

const CONFIG: Record<RoleName | "shared", { title: string; subtitle: string; icon: typeof Users; side: string; points: string[] }> = {
  shared: {
    title: "TechManjari Portal Login",
    subtitle: "Sign in as TPO, Team Participant, Mentor, or Judge — we'll take you straight to your portal.",
    icon: ShieldCheck,
    side: "One login for TechManjari: TPO, Teams, Mentors & Judges.",
    points: ["TPO Admin & Marksheet", "Participant Team Portal", "Faculty Mentor Portal", "Judge Scoring Portal"],
  },
  tpo: {
    title: "TPO Admin Login", subtitle: "Sign in with your authorized TPO email.", icon: ShieldCheck,
    side: "Manage ideas, teams, floor plan, mentors, judges & marksheet.",
    points: ["Publish project ideas", "Allocate venue slots", "Manage judges & marksheet", "Grant final approval"],
  },
  team_leader: {
    title: "Team Portal Login", subtitle: "Team leaders sign in after activating their account.", icon: Users,
    side: "Track your registration, venue location, daily uploads & reviews.",
    points: ["View assigned venue slot", "Upload Day 1–4 progress", "See upcoming reviews", "Manage team members"],
  },
  mentor: {
    title: "Mentor Portal Login", subtitle: "Use your official email and activated account.", icon: GraduationCap,
    side: "Guide your assigned teams from proposal to showcase.",
    points: ["Review assigned projects", "View Day 1–4 uploads", "Schedule reviews", "Accept projects"],
  },
  judge: {
    title: "Judge Portal Login", subtitle: "Sign in with the credentials sent by the TPO.", icon: Award,
    side: "Evaluate your allocated slots and score projects out of 50.",
    points: ["View teams by slot", "Score across 5 criteria", "Save draft or submit", "Track judging progress"],
  },
};

const schema = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Password is required") });

export default function PortalLoginPage({ role }: { role?: RoleName }) {
  const cfg = CONFIG[role ?? "shared"];
  const { signIn, profile, loading } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [show, setShow] = useState(false);
  const [changePwAfterLogin, setChangePwAfterLogin] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [demoTab, setDemoTab] = useState<RoleName>(role ?? "tpo");
  const [backendMode, setBackendMode] = useState<BackendMode>(isSupabaseConfigured ? "supabase" : "local");
  useEffect(() => {
    void getBackendStatus().then((s) => setBackendMode(s.mode));
  }, []);
  const { register, handleSubmit, setValue, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  if (!loading && profile && (!role || profile.role === role)) {
    if (profile.must_change_password) return <Navigate to="/change-password" replace />;
    const target = from && from.startsWith(ROLE_HOME[profile.role]) ? from : ROLE_HOME[profile.role];
    return <Navigate to={target} replace />;
  }

  const doSignIn = async (email: string, password: string) => {
    try {
      const p = await signIn(email, password, role);
      toast.success(`Welcome back, ${p.full_name.split(" ")[0]}! (${ROLE_LABEL[p.role]})`);
      if (p.must_change_password || changePwAfterLogin) {
        navigate("/change-password", { replace: true });
        return;
      }
      navigate(from && from.startsWith(ROLE_HOME[p.role]) ? from : ROLE_HOME[p.role], { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const onSubmit = handleSubmit(({ email, password }) => doSignIn(email, password));

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hero-grid relative hidden flex-col justify-between bg-navy p-12 text-white lg:flex">
        <Logo light subtitle="GMIU Science & Tech Fest" />
        <div>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10"><cfg.icon className="h-7 w-7 text-teal" /></span>
          <h2 className="mt-6 text-3xl font-extrabold leading-tight">{cfg.side}</h2>
          <ul className="mt-8 grid grid-cols-2 gap-3 text-sm text-slate-300">
            {cfg.points.map((p) => <li key={p} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-teal" />{p}</li>)}
          </ul>
        </div>
        <p className="text-xs text-slate-500">Protected by role-based access control. Visitors do not need to log in.</p>
      </div>

      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link to="/" className="mb-10 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy"><ArrowLeft className="h-4 w-4" /> Back to home</Link>
          <div className="lg:hidden"><Logo /></div>
          <h1 className="mt-6 text-2xl font-bold text-navy lg:mt-0">{cfg.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{cfg.subtitle}</p>

          {backendMode === "neon" && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-800">
              <Database className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Connected to <b>Neon PostgreSQL</b>. Sign in with your account credentials.</span>
            </div>
          )}

          {backendMode === "local" && (
            <div className="mt-4 rounded-xl border border-royal/20 bg-royal-50/70 p-3.5 text-xs text-slate-700">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-semibold text-navy">
                  <Sparkles className="h-3.5 w-3.5 text-royal" /> Local Demo Mode
                </p>
                <button
                  type="button"
                  onClick={() => { void resetLocalDemoData().then(() => toast.success("Demo data reset to defaults")); }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-navy"
                >
                  <RotateCcw className="h-3 w-3" /> Reset data
                </button>
              </div>
              {!role && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {(["tpo", "team_leader", "mentor", "judge"] as RoleName[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setDemoTab(r)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${demoTab === r ? "bg-navy text-white" : "bg-white text-slate-600 hover:bg-slate-100"}`}
                    >
                      {ROLE_LABEL[r]}
                    </button>
                  ))}
                </div>
              )}
              <p className="mt-2 text-slate-600">
                Click a demo account to sign in immediately (default password: <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">{LOCAL_DEFAULT_PASSWORD}</code>).
              </p>
              <div className="mt-2 space-y-1.5">
                {LOCAL_DEMO_ACCOUNTS[role ?? demoTab].map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setValue("email", acc.email);
                      setValue("password", acc.password);
                      void doSignIn(acc.email, acc.password);
                    }}
                    className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left transition-colors hover:border-royal hover:bg-royal-50/40"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-navy">{acc.label}</span>
                      <span className="block truncate text-[11px] text-slate-500">{acc.email} · {acc.hint}</span>
                    </span>
                    <span className="ml-2 shrink-0 rounded bg-royal px-2 py-0.5 text-[11px] font-semibold text-white">Sign in</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={onSubmit} className="mt-6 space-y-5" noValidate>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" {...register("email")} aria-invalid={!!errors.email} className="mt-1.5" placeholder="you@college.edu" />
              <FieldError message={errors.email?.message} />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <button type="button" onClick={() => setForgotOpen(true)} className="text-xs font-medium text-royal hover:underline">Forgot password?</button>
              </div>
              <div className="relative mt-1.5">
                <Input id="password" type={show ? "text" : "password"} autoComplete="current-password" {...register("password")} aria-invalid={!!errors.password} className="pr-10" />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <FieldError message={errors.password?.message} />
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
                <input
                  type="checkbox"
                  checked={changePwAfterLogin}
                  onChange={(e) => setChangePwAfterLogin(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-[#F47735]"
                />
                Change password after signing in
              </label>
            </div>
            <Button type="submit" className="w-full" size="lg" loading={isSubmitting}><LogIn /> Sign in</Button>
          </form>

          <div className="mt-6 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
            <span>New team? <Link to="/register" className="font-semibold text-royal hover:underline">Register team</Link></span>
            <span>Visiting? <Link to="/visitor-register" className="font-semibold text-teal-600 hover:underline">Visitor pass</Link></span>
          </div>
          {role && (
            <div className="mt-6 border-t pt-4 text-center text-xs text-slate-500">
              <Link to="/login" className="font-medium text-royal hover:underline">Use shared TechManjari login</Link>
            </div>
          )}
        </div>
      </div>
      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} />
    </div>
  );
}

function ForgotPasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const send = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email)) return toast.error("Enter a valid email");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error && !/rate/i.test(error.message)) return toast.error(error.message);
    setSent(true); // generic response – never reveal whether the email exists
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) { setSent(false); setEmail(""); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset your password</DialogTitle>
          <DialogDescription>We'll email you a secure link to set a new password.</DialogDescription>
        </DialogHeader>
        {sent ? (
          <p className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-700">If an account exists for <b>{email}</b>, a reset link is on its way.</p>
        ) : (
          <div>
            <Label htmlFor="reset-email">Email</Label>
            <Input id="reset-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5" />
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          {!sent && <Button onClick={send} loading={busy}>Send reset link</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
