import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Crown, Info, Lightbulb, Plus, Search, Send, Trash2, UserRound, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CategoryBadge, EmptyState, FieldError, InfoRow, LoadingScreen } from "@/components/common/misc";
import { StudentFields } from "@/components/common/StudentFields";
import { Select } from "@/components/ui/input";
import { categoryById, DEFAULT_EDITION, EDITIONS } from "@/lib/constants";
import { callFunction, rpc, supabase } from "@/lib/supabase";
import { emptyStudent, teamRegistrationSchema, type TeamRegistrationForm } from "@/lib/validation";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { cn, errorMessage } from "@/lib/utils";
import type { ProjectIdea } from "@/types/database";

const STEPS = ["Select Project", "Team Details", "Team Leader", "Team Members", "Review & Submit"];
const MAX_TEAM = 5;

export default function TeamRegistrationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [ideaSearch, setIdeaSearch] = useState("");
  const [agree, setAgree] = useState(false);
  const [editionYear, setEditionYear] = useState<number>(DEFAULT_EDITION);
  const [submitting, setSubmitting] = useState(false);
  const [checkingName, setCheckingName] = useState(false);

  const ideas = useQuery(async () =>
    unwrap(await supabase.from("project_ideas").select("*").eq("status", "PUBLISHED").order("title")) as ProjectIdea[]);
  const registeredQuery = useQuery(() => rpc<string[]>("get_registered_idea_ids", { p_edition: editionYear }), [editionYear]);
  const registeredSet = useMemo(() => new Set(registeredQuery.data ?? []), [registeredQuery.data]);

  const form = useForm<TeamRegistrationForm>({
    resolver: zodResolver(teamRegistrationSchema),
    mode: "onTouched",
    defaultValues: { team_name: "", project_id: params.get("idea") ?? "", leader: { ...emptyStudent }, members: [] },
  });
  const { register, control, handleSubmit, trigger, watch, setError, getValues, formState: { errors } } = form;
  const members = useFieldArray({ control, name: "members" });

  const projectId = watch("project_id");
  const selected = ideas.data?.find((i) => i.id === projectId);

  // skip the selection step when arriving from "Register for This Idea" (unless already registered)
  useEffect(() => {
    const paramId = params.get("idea");
    if (!ideas.data || !registeredQuery.data || !paramId) return;
    if (registeredSet.has(paramId)) {
      toast.error("This project idea is already registered. Please select another available idea.");
      return;
    }
    if (ideas.data.some((i) => i.id === paramId)) setStep(1);
  }, [ideas.data, registeredQuery.data, registeredSet, params]);

  const filteredIdeas = useMemo(() => {
    const q = ideaSearch.toLowerCase();
    return (ideas.data ?? []).filter((i) => !q || i.title.toLowerCase().includes(q) || categoryById(i.category_id).name.toLowerCase().includes(q));
  }, [ideas.data, ideaSearch]);

  const next = async () => {
    let ok = false;
    if (step === 0) ok = await trigger("project_id");
    if (step === 1) {
      ok = await trigger("team_name");
      if (ok) {
        setCheckingName(true);
        try {
          const free = await rpc<boolean>("check_team_name_available", { p_name: getValues("team_name") });
          if (!free) {
            setError("team_name", { message: "This team name is already taken" });
            ok = false;
          }
        } catch { /* server re-checks on submit */ }
        setCheckingName(false);
      }
    }
    if (step === 2) ok = await trigger("leader");
    if (step === 3) ok = await trigger(["leader", "members"]);
    if (ok) {
      setStep((s) => s + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else toast.error("Please fix the highlighted fields");
  };

  const onSubmit = handleSubmit(async (values) => {
    if (!agree) return toast.error("Please confirm the declaration");
    setSubmitting(true);
    try {
      const res = await callFunction<{ registration_id: string; team_name: string }>("register-team", { ...values, edition_year: editionYear });
      navigate("/register/success", {
        replace: true,
        state: { registrationId: res.registration_id, teamName: res.team_name, email: values.leader.email, project: selected?.title },
      });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }, () => toast.error("Some details are invalid – please review each step"));

  if (ideas.loading) return <LoadingScreen label="Loading project ideas…" />;
  const teamSize = 1 + members.fields.length;

  return (
    <div className="bg-background">
      <section className="hero-grid bg-navy text-white">
        <div className="container py-12">
          <h1 className="text-3xl font-extrabold tracking-tight">Student Team Registration</h1>
          <p className="mt-2 text-slate-300">Register your team for a published project idea. Maximum {MAX_TEAM} members including the team leader.</p>
        </div>
      </section>

      <div className="container max-w-4xl py-10">
        {/* Stepper */}
        <ol className="mb-8 grid grid-cols-5 gap-2">
          {STEPS.map((label, i) => (
            <li key={label} className="flex flex-col items-center gap-2 text-center">
              <span className={cn("flex h-9 w-9 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors",
                i < step ? "border-teal bg-teal text-white" : i === step ? "border-royal bg-royal text-white" : "border-slate-200 bg-white text-slate-400")}>
                {i < step ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              <span className={cn("hidden text-xs font-medium sm:block", i === step ? "text-navy" : "text-slate-400")}>{label}</span>
            </li>
          ))}
        </ol>

        <form onSubmit={onSubmit} noValidate>
          <Card className="p-6 sm:p-8">
            {step === 0 && (
              <div>
                <h2 className="text-xl font-bold text-navy">Step 1 · Select a project idea</h2>
                <p className="mt-1 text-sm text-slate-500">Choose the published idea your team wants to work on.</p>
                <div className="relative mt-5">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input value={ideaSearch} onChange={(e) => setIdeaSearch(e.target.value)} placeholder="Search by title or category" className="pl-9" />
                </div>
                {filteredIdeas.length === 0 ? (
                  <div className="mt-5"><EmptyState icon={Lightbulb} title="No published ideas found" /></div>
                ) : (
                  <div className="mt-5 grid max-h-[28rem] gap-3 overflow-y-auto pr-1 scrollbar-thin sm:grid-cols-2">
                    {filteredIdeas.map((idea) => {
                      const isTaken = registeredSet.has(idea.id);
                      return (
                        <label
                          key={idea.id}
                          className={cn(
                            "rounded-xl border-2 p-4 transition-all",
                            isTaken
                              ? "cursor-not-allowed border-slate-200 bg-[#E9E8EF]/60 opacity-70"
                              : projectId === idea.id
                                ? "cursor-pointer border-royal bg-royal-50/50"
                                : "cursor-pointer border-slate-200 bg-white hover:border-royal/50",
                          )}
                        >
                          <input type="radio" value={idea.id} disabled={isTaken} {...register("project_id")} className="sr-only" />
                          <div className="flex items-start justify-between gap-2">
                            <CategoryBadge categoryId={idea.category_id} />
                            {isTaken ? (
                              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                Registered
                              </span>
                            ) : (
                              projectId === idea.id && <span className="flex h-5 w-5 items-center justify-center rounded-full bg-royal text-white"><Check className="h-3 w-3" /></span>
                            )}
                          </div>
                          <p className="mt-2 font-semibold text-navy">{idea.title}</p>
                          <p className="mt-1 line-clamp-2 text-sm text-slate-500">{idea.abstract}</p>
                        </label>
                      );
                    })}
                  </div>
                )}
                <FieldError message={errors.project_id?.message} />
              </div>
            )}

            {step === 1 && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-bold text-navy">Step 2 · Team details</h2>
                  <p className="mt-1 text-sm text-slate-500">Give your team a unique name.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="team_name">Team Name *</Label>
                    <Input id="team_name" {...register("team_name")} aria-invalid={!!errors.team_name} placeholder="e.g. Code Crusaders" className="mt-1.5" />
                    <FieldError message={errors.team_name?.message} />
                  </div>
                  <div>
                    <Label htmlFor="edition_year">TechManjari Edition *</Label>
                    <Select id="edition_year" value={String(editionYear)} onChange={(e) => setEditionYear(Number(e.target.value))} className="mt-1.5">
                      {EDITIONS.map((yr) => <option key={yr} value={yr}>TechManjari {yr}</option>)}
                    </Select>
                  </div>
                </div>
                {selected && (
                  <div className="rounded-xl border bg-slate-50 p-4">
                    <dl className="grid gap-4 sm:grid-cols-2">
                      <InfoRow label="Selected Project" value={selected.title} />
                      <InfoRow label="Project Category" value={<CategoryBadge categoryId={selected.category_id} />} />
                    </dl>
                    <button type="button" className="mt-3 text-sm font-medium text-royal hover:underline" onClick={() => setStep(0)}>Change project</button>
                  </div>
                )}
                <p className="flex gap-2 rounded-lg bg-royal-50 p-3 text-sm text-royal-700"><Info className="mt-0.5 h-4 w-4 shrink-0" /> Team leader details are collected in the next step. The leader receives the Team Portal login.</p>
              </div>
            )}

            {step === 2 && (
              <div>
                <h2 className="flex items-center gap-2 text-xl font-bold text-navy"><Crown className="h-5 w-5 text-amber-500" /> Step 3 · Team leader details</h2>
                <p className="mb-5 mt-1 text-sm text-slate-500">An account activation link will be emailed to this address.</p>
                <StudentFields register={register} errors={errors} prefix="leader" getValues={getValues} />
              </div>
            )}

            {step === 3 && (
              <div>
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-navy">Step 4 · Team members</h2>
                    <p className="mt-1 text-sm text-slate-500">Add up to {MAX_TEAM - 1} members. You can also register solo.</p>
                  </div>
                  <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", teamSize >= MAX_TEAM ? "bg-amber-50 text-amber-700" : "bg-teal-50 text-teal-600")}>
                    <Users className="mr-1 inline h-4 w-4" />{teamSize} / {MAX_TEAM} members
                  </span>
                </div>
                <div className="mb-4 flex items-center gap-3 rounded-xl border bg-slate-50 p-4">
                  <Crown className="h-5 w-5 text-amber-500" />
                  <div className="text-sm"><p className="font-semibold text-navy">{watch("leader.full_name")} <span className="font-normal text-slate-500">(Team Leader)</span></p><p className="text-slate-500">{watch("leader.enrollment_number")} · {watch("leader.email")}</p></div>
                </div>
                <div className="space-y-4">
                  {members.fields.map((f, i) => (
                    <div key={f.id} className="rounded-xl border p-5">
                      <div className="mb-4 flex items-center justify-between">
                        <p className="flex items-center gap-2 font-semibold text-navy"><UserRound className="h-4 w-4 text-royal" /> Member {i + 2}</p>
                        <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => members.remove(i)}><Trash2 /> Remove</Button>
                      </div>
                      <StudentFields register={register} errors={errors} prefix={`members.${i}`} getValues={getValues} />
                    </div>
                  ))}
                </div>
                {teamSize < MAX_TEAM ? (
                  <Button type="button" variant="outline" className="mt-4 w-full border-dashed" onClick={() => members.append({ ...emptyStudent })}>
                    <Plus /> Add Member
                  </Button>
                ) : (
                  <p className="mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" /> Maximum team size reached. After registering, the team leader can request additional members from the Team Portal.
                  </p>
                )}
                {typeof errors.members?.message === "string" && <FieldError message={errors.members.message} />}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold text-navy">Step 5 · Review &amp; submit</h2>
                  <p className="mt-1 text-sm text-slate-500">Check everything before submitting. Registration status will be <b>PENDING</b> until the TPO reviews it.</p>
                </div>
                <dl className="grid gap-4 rounded-xl border bg-slate-50 p-5 sm:grid-cols-3">
                  <InfoRow label="Team Name" value={watch("team_name")} />
                  <InfoRow label="Project" value={selected?.title} />
                  <InfoRow label="Category" value={selected && categoryById(selected.category_id).name} />
                </dl>
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                      <tr><th className="p-3">Name</th><th className="p-3">Enrollment</th><th className="p-3">Email</th><th className="p-3">Class / Sem</th><th className="p-3">Branch</th></tr>
                    </thead>
                    <tbody>
                      {[watch("leader"), ...watch("members")].map((m, i) => (
                        <tr key={i} className="border-t">
                          <td className="p-3 font-medium">{m.full_name} {i === 0 && <Crown className="ml-1 inline h-3.5 w-3.5 text-amber-500" />}</td>
                          <td className="p-3 uppercase">{m.enrollment_number}</td>
                          <td className="p-3">{m.email}</td>
                          <td className="p-3">{m.class_name} / {m.semester}</td>
                          <td className="p-3">{m.branch}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <label className="flex cursor-pointer gap-3 rounded-xl border p-4 text-sm text-slate-600">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-royal" />
                  I confirm that all members have agreed to join this team and that the details above are correct.
                </label>
              </div>
            )}

            <div className="mt-8 flex justify-between gap-3 border-t pt-6">
              {step > 0 ? (
                <Button type="button" variant="outline" onClick={() => setStep(step - 1)} disabled={submitting}><ArrowLeft /> Back</Button>
              ) : (
                <Button asChild variant="ghost"><Link to="/ideas"><ArrowLeft /> Browse ideas</Link></Button>
              )}
              {step < STEPS.length - 1 ? (
                <Button type="button" onClick={next} loading={checkingName}>Continue <ArrowRight /></Button>
              ) : (
                <Button type="submit" variant="teal" loading={submitting} disabled={!agree}><Send /> Submit Registration</Button>
              )}
            </div>
          </Card>
        </form>
      </div>
    </div>
  );
}
