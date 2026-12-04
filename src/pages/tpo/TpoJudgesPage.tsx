import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Award, Check, Copy, KeyRound, Mail, Plus, Power, SlidersHorizontal, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CategoryBadge, EmptyState, ErrorState, FieldError, LocationBadge, PageHeader, SearchInput, StatCard, TableSkeleton } from "@/components/common/misc";
import { useEdition } from "@/contexts/EditionContext";
import { CATEGORIES, CATEGORY_FLOOR_ORDER, categoryById } from "@/lib/constants";
import { rpc } from "@/lib/supabase";
import { judgeCreateSchema, type JudgeCreateForm } from "@/lib/validation";
import { useQuery } from "@/hooks/useQuery";
import { cn, errorMessage } from "@/lib/utils";
import type { JudgeProfile, Slot, SlotPosition, Team } from "@/types/database";

interface VenueOverview {
  slots: Slot[];
  positions: (SlotPosition & { slot_code: string; location_code: string; team: Team | null })[];
  unassigned_teams: Team[];
}

export default function TpoJudgesPage() {
  const { edition } = useEdition();
  const q = useQuery(() => rpc<JudgeProfile[]>("tpo_list_judges", { p_edition: edition }), [edition]);
  const venue = useQuery(() => rpc<VenueOverview>("tpo_venue_overview", { p_edition: edition }), [edition]);

  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [credModal, setCredModal] = useState<{ judge: JudgeProfile; password: string; emailSent: boolean } | null>(null);
  const [allocJudge, setAllocJudge] = useState<JudgeProfile | null>(null);
  const [selSlotIds, setSelSlotIds] = useState<string[]>([]);
  const [selTeamIds, setSelTeamIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const form = useForm<JudgeCreateForm>({
    resolver: zodResolver(judgeCreateSchema),
    defaultValues: { full_name: "", email: "", phone: "", organization: "", designation: "", category_id: 3 },
  });

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return (q.data ?? []).filter((j) => {
      if (catFilter !== "all" && j.category_id !== Number(catFilter)) return false;
      if (s && !`${j.full_name} ${j.email} ${j.organization ?? ""}`.toLowerCase().includes(s)) return false;
      return true;
    });
  }, [q.data, search, catFilter]);

  const onCreate = form.handleSubmit(async (values) => {
    try {
      const res = await rpc<{ judge: JudgeProfile; temp_password: string; email_sent: boolean }>("tpo_create_judge", {
        p_edition: edition,
        p_full_name: values.full_name,
        p_email: values.email,
        p_phone: values.phone || null,
        p_organization: values.organization || null,
        p_designation: values.designation || null,
        p_category_id: Number(values.category_id),
      });
      setCreateOpen(false);
      form.reset({ full_name: "", email: "", phone: "", organization: "", designation: "", category_id: 3 });
      setCredModal({ judge: res.judge, password: res.temp_password, emailSent: res.email_sent });
      toast.success(`Judge ${res.judge.full_name} created`);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  const openAlloc = (j: JudgeProfile) => {
    setAllocJudge(j);
    const allocs = j.allocations ?? [];
    setSelSlotIds(allocs.filter((a) => a.allocation_type === "SLOT" && a.slot_id).map((a) => a.slot_id!));
    setSelTeamIds(allocs.filter((a) => a.allocation_type === "TEAM" && a.team_id).map((a) => a.team_id!));
  };

  const saveAlloc = async () => {
    if (!allocJudge) return;
    setBusy(true);
    try {
      await rpc("tpo_set_judge_allocations", {
        p_judge_id: allocJudge.id,
        p_slot_ids: selSlotIds,
        p_team_ids: selTeamIds,
      });
      toast.success(`Updated allocations for ${allocJudge.full_name}`);
      setAllocJudge(null);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (j: JudgeProfile) => {
    try {
      await rpc("tpo_toggle_judge_active", { p_judge_id: j.id, p_active: !j.is_active });
      toast.success(j.is_active ? "Judge deactivated" : "Judge activated");
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  // Slots & Teams in the selected judge's category
  const judgeCatSlots = useMemo(() => {
    if (!allocJudge || !venue.data) return [];
    return venue.data.slots.filter((s) => s.category_id === allocJudge.category_id).sort((a, b) => a.slot_number - b.slot_number);
  }, [allocJudge, venue.data]);

  const judgeCatTeams = useMemo(() => {
    if (!allocJudge || !venue.data) return [];
    const placed = venue.data.positions
      .filter((p) => p.team && p.team.project?.category_id === allocJudge.category_id)
      .map((p) => p.team!);
    const unplaced = venue.data.unassigned_teams.filter((t) => t.project?.category_id === allocJudge.category_id);
    return [...placed, ...unplaced];
  }, [allocJudge, venue.data]);

  const judges = q.data ?? [];
  const totalAssigned = judges.reduce((s, j) => s + (j.assigned_team_count ?? 0), 0);
  const totalScored = judges.reduce((s, j) => s + (j.scored_team_count ?? 0), 0);

  return (
    <div>
      <PageHeader
        title="Judges & Slot Allocation"
        description={`TechManjari ${edition} · Create judges, auto-email temporary credentials, and allocate whole slots or specific teams.`}
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Judges" }]}
        actions={<Button onClick={() => setCreateOpen(true)}><Plus /> Create Judge</Button>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label={`Judges (${edition})`} value={judges.length} icon={Award} tone="royal" loading={q.loading} />
        <StatCard label="Total Team Evaluations Assigned" value={totalAssigned} icon={Users} tone="teal" loading={q.loading} />
        <StatCard label="Submitted Evaluations" value={totalScored} hint={totalAssigned > 0 ? `${Math.round((totalScored / totalAssigned) * 100)}% complete` : undefined} icon={Check} tone="emerald" loading={q.loading} />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={search} onChange={setSearch} placeholder="Judge name, email, organization…" />
          <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="sm:w-48" aria-label="Category filter">
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>

        {q.loading ? <TableSkeleton cols={6} /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : filtered.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={Award}
              title="No judges yet"
              description="Create a judge for this edition and allocate them to slots or teams."
              action={<Button onClick={() => setCreateOpen(true)}><Plus /> Create Judge</Button>}
            />
          </div>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Judge</TH>
                <TH>Category</TH>
                <TH>Allocations</TH>
                <TH>Progress</TH>
                <TH>Account</TH>
                <TH className="text-right">Actions</TH>
              </TR>
            </THead>
            <TBody>
              {filtered.map((j) => {
                const slotAllocs = (j.allocations ?? []).filter((a) => a.allocation_type === "SLOT");
                const teamAllocs = (j.allocations ?? []).filter((a) => a.allocation_type === "TEAM");
                return (
                  <TR key={j.id}>
                    <TD>
                      <p className="font-semibold text-navy">{j.full_name}</p>
                      <p className="text-xs text-slate-500">{j.email}{j.organization ? ` · ${j.organization}` : ""}</p>
                    </TD>
                    <TD><CategoryBadge categoryId={j.category_id} /></TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {slotAllocs.map((a) => (
                          <span key={a.id} className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-700">
                            {a.slot_code}
                          </span>
                        ))}
                        {teamAllocs.map((a) => (
                          <span key={a.id} className="rounded bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">
                            {a.team_name}
                          </span>
                        ))}
                        {slotAllocs.length === 0 && teamAllocs.length === 0 && <span className="text-xs text-slate-400">No allocations</span>}
                      </div>
                    </TD>
                    <TD>
                      <p className="font-mono text-xs font-semibold text-navy">
                        {j.scored_team_count ?? 0} / {j.assigned_team_count ?? 0} judged
                      </p>
                    </TD>
                    <TD>
                      <div className="flex flex-col gap-1">
                        <span className={cn("inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-semibold", j.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600")}>
                          {j.is_active ? "Active" : "Inactive"}
                        </span>
                        {j.must_change_password && (
                          <span className="inline-flex w-fit items-center gap-1 text-[11px] text-amber-700">
                            <KeyRound className="h-3 w-3" /> First-login reset pending
                          </span>
                        )}
                      </div>
                    </TD>
                    <TD>
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => openAlloc(j)}>
                          <SlidersHorizontal /> Allocate
                        </Button>
                        <Button size="icon" variant="ghost" onClick={() => void toggleActive(j)} title={j.is_active ? "Deactivate" : "Activate"} aria-label="Toggle active">
                          <Power className={cn("h-4 w-4", j.is_active ? "text-emerald-600" : "text-slate-400")} />
                        </Button>
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
      </Card>

      {/* Create Judge Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Judge (TechManjari {edition})</DialogTitle>
            <DialogDescription>
              A temporary password will be auto-generated and emailed to the judge. They must change it on first login.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onCreate} className="space-y-4" noValidate>
            <div>
              <Label htmlFor="j-name">Full Name *</Label>
              <Input id="j-name" {...form.register("full_name")} placeholder="e.g. Dr. Sameer Kulkarni" className="mt-1" />
              <FieldError message={form.formState.errors.full_name?.message} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="j-email">Email *</Label>
                <Input id="j-email" type="email" {...form.register("email")} placeholder="judge@org.com" className="mt-1" />
                <FieldError message={form.formState.errors.email?.message} />
              </div>
              <div>
                <Label htmlFor="j-phone">Mobile</Label>
                <Input id="j-phone" {...form.register("phone")} placeholder="9825012345" className="mt-1" />
                <FieldError message={form.formState.errors.phone?.message} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="j-org">Organization</Label>
                <Input id="j-org" {...form.register("organization")} placeholder="e.g. TCS Research" className="mt-1" />
              </div>
              <div>
                <Label htmlFor="j-desig">Designation</Label>
                <Input id="j-desig" {...form.register("designation")} placeholder="e.g. Principal Scientist" className="mt-1" />
              </div>
            </div>
            <div>
              <Label htmlFor="j-cat">Category Assignment *</Label>
              <Select id="j-cat" {...form.register("category_id")} className="mt-1">
                {CATEGORY_FLOOR_ORDER.map((id) => {
                  const c = categoryById(id);
                  return <option key={id} value={id}>{c.name}</option>;
                })}
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" loading={form.formState.isSubmitting}>Create &amp; Send Credentials</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Credentials Notice Dialog */}
      <Dialog open={!!credModal} onOpenChange={(o) => !o && setCredModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Mail className="h-5 w-5 text-royal" /> Judge Account Created</DialogTitle>
            <DialogDescription>
              {credModal?.emailSent
                ? `Login credentials were emailed to ${credModal.judge.email}.`
                : `SMTP email was skipped/unavailable — share these temporary credentials securely with ${credModal?.judge.full_name}.`}
            </DialogDescription>
          </DialogHeader>
          {credModal && (
            <div className="space-y-2 rounded-xl border bg-slate-50 p-4 text-sm">
              <p><b>Email:</b> <span className="font-mono">{credModal.judge.email}</span></p>
              <p><b>Temporary Password:</b> <span className="font-mono font-bold text-navy">{credModal.password}</span></p>
              <p className="text-xs text-amber-700">The judge will be forced to change this password on first login.</p>
            </div>
          )}
          <DialogFooter>
            {credModal && (
              <Button
                variant="outline"
                onClick={() => {
                  void navigator.clipboard?.writeText(`Email: ${credModal.judge.email}\nPassword: ${credModal.password}`);
                  toast.success("Copied credentials");
                }}
              >
                <Copy /> Copy
              </Button>
            )}
            <Button onClick={() => setCredModal(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Allocate Slots / Teams Dialog */}
      <Dialog open={!!allocJudge} onOpenChange={(o) => !o && setAllocJudge(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Allocate Slots &amp; Teams · {allocJudge?.full_name}</DialogTitle>
            <DialogDescription>
              Category: <b>{allocJudge && categoryById(allocJudge.category_id).name}</b>. Select whole slots (up to 10 teams per slot) and/or specific teams.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-5 overflow-y-auto pr-1 scrollbar-thin">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Whole Slots ({judgeCatSlots.length})</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {judgeCatSlots.map((slot) => {
                  const cnt = venue.data?.positions.filter((p) => p.slot_id === slot.id).length ?? 0;
                  const checked = selSlotIds.includes(slot.id);
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() =>
                        setSelSlotIds((prev) => (prev.includes(slot.id) ? prev.filter((x) => x !== slot.id) : [...prev, slot.id]))
                      }
                      className={cn(
                        "flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-all",
                        checked ? "border-royal bg-royal-50 font-bold text-royal" : "bg-white text-slate-700 hover:border-slate-300",
                      )}
                    >
                      <span className="font-mono">{slot.code}</span>
                      <span className="text-[11px] opacity-75">{cnt}/10</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Or Specific Teams ({judgeCatTeams.length})</p>
              {judgeCatTeams.length === 0 ? (
                <p className="text-xs text-slate-400">No teams in this category for {edition}.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {judgeCatTeams.map((t) => {
                    const checked = selTeamIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setSelTeamIds((prev) => (prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]))
                        }
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-all",
                          checked ? "border-teal bg-teal-50 font-semibold text-teal-800" : "bg-white text-slate-700 hover:border-slate-300",
                        )}
                      >
                        <span className="truncate">{t.name}</span>
                        <LocationBadge location={t.slot_position?.location_code} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAllocJudge(null)}>Cancel</Button>
            <Button loading={busy} onClick={() => void saveAlloc()}>Save Allocations</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
