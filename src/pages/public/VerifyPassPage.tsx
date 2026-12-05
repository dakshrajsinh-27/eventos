import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Building2, CheckCircle2, GraduationCap, QrCode, Search, ShieldAlert, Ticket, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge } from "@/components/common/misc";
import { useAuth } from "@/contexts/AuthContext";
import { EVENT_NAME } from "@/lib/constants";
import { rpc } from "@/lib/supabase";
import { errorMessage, fmtDate } from "@/lib/utils";
import type { Visitor } from "@/types/database";

interface VerifyResult {
  valid: boolean;
  visitor?: Visitor;
}

export default function VerifyPassPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [inputCode, setInputCode] = useState(code ?? "");
  const [loading, setLoading] = useState(Boolean(code));
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  const verifyCode = async (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await rpc<VerifyResult>("verify_visitor_pass", { p_code: clean });
      setResult(res);
    } catch (e) {
      toast.error(errorMessage(e));
      setResult({ valid: false });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (code) {
      setInputCode(code);
      void verifyCode(code);
    }
  }, [code]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputCode.trim();
    if (!clean) return;
    navigate(`/verify-pass/${encodeURIComponent(clean)}`);
  };

  const markEntry = async () => {
    if (!result?.visitor) return;
    setCheckingIn(true);
    try {
      const updated = await rpc<Visitor>("tpo_checkin_visitor", { p_code: result.visitor.visitor_code });
      setResult({ valid: true, visitor: updated });
      toast.success(`Gate check-in marked for ${updated.full_name} (${updated.visitor_code})`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCheckingIn(false);
    }
  };

  const v = result?.visitor;

  return (
    <div className="container max-w-2xl py-10 sm:py-14">
      <div className="text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#F5D9CC] px-3.5 py-1 text-xs font-bold text-[#172B65]">
          <QrCode className="h-3.5 w-3.5 text-[#F47735]" /> {EVENT_NAME} Gate Pass Verification
        </span>
        <h1 className="font-display mt-3 text-3xl font-bold tracking-tight text-[#172B65]">Verify Visitor e-ID</h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Scan a pass QR code with your phone camera or enter a Visitor ID (e.g. <span className="font-mono font-semibold">TM27-VIS-1007</span>).
        </p>
      </div>

      <Card className="mt-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Lookup Pass ID</CardTitle>
          <CardDescription>Works for Expert and General visitor passes across all editions.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="Enter Pass ID (TM27-EXP-1001 or TM27-VIS-1007)"
                className="pl-9 font-mono"
              />
            </div>
            <Button type="submit" variant="orange" loading={loading}>Verify Pass</Button>
          </form>
        </CardContent>
      </Card>

      {result && !loading && (
        <Card className="mt-6 overflow-hidden">
          {result.valid && v ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-600 px-6 py-4 text-white">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-6 w-6" />
                  <div>
                    <p className="text-base font-bold">VALID TECHMANJARI {v.edition_year} PASS</p>
                    <p className="text-xs text-emerald-100">Official Gate Verification · GMIU</p>
                  </div>
                </div>
                <span className="rounded-full bg-white/20 px-3 py-1 font-mono text-xs font-bold">{v.visitor_code}</span>
              </div>
              <CardContent className="space-y-4 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E9E8EF] pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Visitor Name</p>
                    <p className="font-display text-2xl font-bold text-[#172B65]">{v.full_name}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={v.visitor_type} />
                    {v.expert_subtype && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E9E8EF] px-2.5 py-0.5 text-xs font-semibold text-[#172B65]">
                        {v.expert_subtype === "SCHOOL" ? <GraduationCap className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5" />}
                        {v.expert_subtype}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-xl bg-[#F8F7F5] p-3">
                    <p className="text-xs text-slate-500">Organization / School</p>
                    <p className="font-semibold text-[#172B65]">{v.organization || "General Guest"}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F7F5] p-3">
                    <p className="text-xs text-slate-500">Gate Entry Status</p>
                    <p className="font-semibold text-[#172B65]">
                      {v.checked_in_at
                        ? `Checked in (${v.check_in_count ?? 1}× · ${fmtDate(v.checked_in_at)})`
                        : "Not checked in yet"}
                    </p>
                  </div>
                  {v.expert_subtype === "SCHOOL" && v.student_count && (
                    <div className="rounded-xl bg-[#F5D9CC]/60 p-3 sm:col-span-2">
                      <p className="text-xs text-[#172B65]/70">Accompanying School Group</p>
                      <p className="font-bold text-[#172B65]">{v.student_count} Students included on this pass</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {profile?.role === "tpo" ? (
                    <Button size="lg" variant="orange" loading={checkingIn} onClick={() => void markEntry()} className="w-full sm:w-auto">
                      <UserCheck /> {v.checked_in_at ? "Record Re-Entry (+1)" : "Mark Gate Check-In"}
                    </Button>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Gate staff / TPO? <Link to="/login" className="font-semibold text-[#F47735] hover:underline">Log in as TPO</Link> to mark entry check-in.
                    </p>
                  )}
                  <Button asChild variant="outline" size="sm">
                    <Link to="/visitor-register"><Ticket /> Register New Visitor</Link>
                  </Button>
                </div>
              </CardContent>
            </>
          ) : (
            <CardContent className="flex flex-col items-center p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                <ShieldAlert className="h-6 w-6" />
              </span>
              <h2 className="mt-3 text-lg font-bold text-[#172B65]">Pass Not Found / Invalid</h2>
              <p className="mt-1 text-sm text-slate-500">
                No registered pass matches <span className="font-mono font-semibold">{inputCode}</span>. Please double-check the Pass ID or ask the visitor to register.
              </p>
            </CardContent>
          )}
        </Card>
      )}
    </div>
  );
}
