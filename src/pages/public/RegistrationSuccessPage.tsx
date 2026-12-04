import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { CheckCircle2, Copy, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LOCAL_DEFAULT_PASSWORD } from "@/lib/localBackend";
import { getBackendStatus, isSupabaseConfigured, type BackendMode } from "@/lib/supabase";

interface State { registrationId: string; teamName: string; email: string; project?: string }

export default function RegistrationSuccessPage() {
  const state = useLocation().state as State | null;
  const [mode, setMode] = useState<BackendMode>(isSupabaseConfigured ? "supabase" : "local");
  useEffect(() => { void getBackendStatus().then((s) => setMode(s.mode)); }, []);
  if (!state?.registrationId) return <Navigate to="/register" replace />;
  const copy = () => navigator.clipboard.writeText(state.registrationId).then(() => toast.success("Registration ID copied"));

  return (
    <div className="container max-w-2xl py-16">
      <Card className="overflow-hidden text-center">
        <div className="hero-grid bg-navy px-8 py-10 text-white">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-teal"><CheckCircle2 className="h-9 w-9" /></span>
          <h1 className="mt-5 text-2xl font-extrabold">Registration submitted!</h1>
          <p className="mt-1 text-slate-300">Team <b>{state.teamName}</b>{state.project && <> · {state.project}</>}</p>
        </div>
        <div className="space-y-6 p-8">
          <div>
            <p className="text-sm text-slate-500">Your registration ID</p>
            <button onClick={copy} className="mt-1 inline-flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2 font-mono text-xl font-bold text-navy hover:bg-slate-200">
              {state.registrationId} <Copy className="h-4 w-4 text-slate-400" />
            </button>
            <p className="mt-2 text-sm"><span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-700">Status: PENDING</span></p>
          </div>
          <div className="flex gap-3 rounded-xl bg-royal-50 p-4 text-left text-sm text-royal-700">
            <Mail className="mt-0.5 h-5 w-5 shrink-0" />
            {mode === "local" ? (
              <p>Your Team Portal account for <b>{state.email}</b> is ready in Local Mode! Sign in at the Team Portal with password <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs font-semibold">{LOCAL_DEFAULT_PASSWORD}</code>.</p>
            ) : (
              <p>We've sent a secure account activation link to <b>{state.email}</b>. Open it to set your password, then sign in to the Team Portal. Check your spam folder if you don't see it within a few minutes.</p>
            )}
          </div>
          <ol className="space-y-2 text-left text-sm text-slate-600">
            <li>1. The TPO reviews your registration.</li>
            <li>2. Once approved, a faculty mentor is assigned.</li>
            <li>3. Track updates, reviews and approvals in the Team Portal.</li>
          </ol>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button asChild variant="navy"><Link to="/team/login">Go to Team Login</Link></Button>
            <Button asChild variant="outline"><Link to="/ideas">Explore more ideas</Link></Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
