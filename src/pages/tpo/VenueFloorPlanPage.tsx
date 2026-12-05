import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight, CheckCircle2, GripVertical, Layers, MapPin, MoveRight, Plus, Printer, Sparkles, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { CategoryBadge, EmptyState, ErrorState, LoadingScreen, PageHeader, SearchInput } from "@/components/common/misc";
import { useEdition } from "@/contexts/EditionContext";
import { CATEGORY_CAPACITY, CATEGORY_FLOOR_ORDER, SLOT_CAPACITY, SLOTS_PER_CATEGORY, TOTAL_VENUE_CAPACITY, categoryById, formatLocationCode } from "@/lib/constants";
import { leaderOf } from "@/lib/queries";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { cn, errorMessage } from "@/lib/utils";
import type { Slot, SlotPosition, Team } from "@/types/database";

interface OverviewPosition extends SlotPosition {
  slot_code: string;
  location_code: string;
  team: Team | null;
}

interface VenueOverview {
  edition_year: number;
  slots: Slot[];
  positions: OverviewPosition[];
  unassigned_teams: Team[];
}

export default function VenueFloorPlanPage() {
  const { edition } = useEdition();
  const q = useQuery(() => rpc<VenueOverview>("tpo_venue_overview", { p_edition: edition }), [edition]);

  const [activeCategoryId, setActiveCategoryId] = useState<number>(3); // default AI
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [unassignedSearch, setUnassignedSearch] = useState("");
  const [busy, setBusy] = useState(false);

  // Swap & Move & Quick Assign state
  const [swapSource, setSwapSource] = useState<OverviewPosition | null>(null);
  const [assignModalPos, setAssignModalPos] = useState<{ slot: Slot; posNum: number } | null>(null);
  const [assignTeamId, setAssignTeamId] = useState("");
  const [moveSource, setMoveSource] = useState<OverviewPosition | null>(null);
  const [moveTargetSlotId, setMoveTargetSlotId] = useState("");
  const [moveTargetPos, setMoveTargetPos] = useState("1");

  // Drag-and-drop state
  const [dragTeamId, setDragTeamId] = useState<string | null>(null);
  const [dragOverSlotId, setDragOverSlotId] = useState<string | null>(null);
  const [dragOverPosKey, setDragOverPosKey] = useState<string | null>(null);

  const data = q.data;

  const positionsBySlot = useMemo(() => {
    const map = new Map<string, OverviewPosition[]>();
    (data?.positions ?? []).forEach((p) => {
      const list = map.get(p.slot_id) ?? [];
      list.push(p);
      map.set(p.slot_id, list);
    });
    return map;
  }, [data?.positions]);

  const categorySlots = useMemo(() => {
    return (data?.slots ?? [])
      .filter((s) => s.category_id === activeCategoryId)
      .sort((a, b) => a.slot_number - b.slot_number);
  }, [data?.slots, activeCategoryId]);

  const selectedSlot = useMemo(() => {
    if (!categorySlots.length) return null;
    return categorySlots.find((s) => s.id === selectedSlotId) ?? categorySlots[0];
  }, [categorySlots, selectedSlotId]);

  const selectedSlotPositions = useMemo(() => {
    if (!selectedSlot) return [];
    const occ = positionsBySlot.get(selectedSlot.id) ?? [];
    return Array.from({ length: SLOT_CAPACITY }, (_, idx) => {
      const posNum = idx + 1;
      const found = occ.find((p) => p.position_number === posNum) ?? null;
      return { posNum, occupied: found };
    });
  }, [selectedSlot, positionsBySlot]);

  const categoryUnassigned = useMemo(() => {
    const s = unassignedSearch.trim().toLowerCase();
    return (data?.unassigned_teams ?? []).filter((t) => {
      if (t.project?.category_id !== activeCategoryId) return false;
      if (!s) return true;
      return t.name.toLowerCase().includes(s) || t.registration_id.toLowerCase().includes(s) || (t.project?.title ?? "").toLowerCase().includes(s);
    });
  }, [data?.unassigned_teams, activeCategoryId, unassignedSearch]);

  const totalPlaced = data?.positions?.length ?? 0;
  const totalUnassigned = data?.unassigned_teams?.length ?? 0;

  const assignTeam = async (slotId: string, teamId: string, position?: number) => {
    setBusy(true);
    try {
      const res = await rpc<{ location_code: string }>("tpo_assign_slot_position", {
        p_edition: edition,
        p_slot_id: slotId,
        p_team_id: teamId,
        p_position: position ?? null,
      });
      toast.success(`Assigned to ${res.location_code}`);
      setSelectedSlotId(slotId);
      setAssignModalPos(null);
      setAssignTeamId("");
      setMoveSource(null);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      setDragTeamId(null);
      setDragOverSlotId(null);
      setDragOverPosKey(null);
    }
  };

  const handleSwapClick = async (pos: OverviewPosition) => {
    if (!swapSource) {
      setSwapSource(pos);
      toast.info(`Selected ${pos.location_code} (${pos.team?.name}). Click another occupied position in ${categoryById(activeCategoryId).short} to swap.`);
      return;
    }
    if (swapSource.id === pos.id) {
      setSwapSource(null);
      return;
    }
    setBusy(true);
    try {
      await rpc("tpo_swap_slot_positions", {
        p_edition: edition,
        p_pos_a_id: swapSource.id,
        p_pos_b_id: pos.id,
      });
      toast.success(`Swapped ${swapSource.location_code} and ${pos.location_code}`);
      setSwapSource(null);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const clearPosition = async (pos: OverviewPosition) => {
    setBusy(true);
    try {
      await rpc("tpo_clear_slot_position", { p_position_id: pos.id });
      toast.success(`Cleared ${pos.location_code}`);
      if (swapSource?.id === pos.id) setSwapSource(null);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const autoAssign = async () => {
    setBusy(true);
    try {
      const res = await rpc<{ assigned: number; skipped: number }>("tpo_auto_assign_slots", { p_edition: edition });
      if (res.assigned === 0 && res.skipped === 0) {
        toast.info("All teams are already assigned to venue positions.");
      } else {
        toast.success(`Auto-assigned ${res.assigned} team(s)${res.skipped > 0 ? ` · ${res.skipped} skipped (slots full)` : ""}`);
      }
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const openMoveDialog = (pos: OverviewPosition) => {
    setMoveSource(pos);
    const firstAvail = categorySlots.find((s) => {
      const cnt = (positionsBySlot.get(s.id) ?? []).length;
      return s.id === pos.slot_id || cnt < s.capacity;
    }) ?? categorySlots[0];
    if (firstAvail) {
      setMoveTargetSlotId(firstAvail.id);
      const occ = new Set((positionsBySlot.get(firstAvail.id) ?? []).map((p) => p.position_number));
      const freePos = Array.from({ length: 10 }, (_, i) => i + 1).find((n) => !occ.has(n)) ?? 1;
      setMoveTargetPos(String(freePos));
    }
  };

  if (q.loading) return <LoadingScreen label="Loading TechManjari venue floor plan…" />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;

  const activeCategory = categoryById(activeCategoryId);

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title="Venue & Floor Plan Allocation"
          description={`TechManjari ${edition} · 4 categories × ${SLOTS_PER_CATEGORY} blocks × ${SLOT_CAPACITY} projects = ${TOTAL_VENUE_CAPACITY} total capacity (${totalPlaced} placed · ${totalUnassigned} unassigned).`}
          crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Floor Plan" }]}
          actions={
            <>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer /> Print {activeCategory.short} Plan
              </Button>
              <Button variant="teal" onClick={autoAssign} loading={busy} disabled={totalUnassigned === 0}>
                <Sparkles /> Auto-assign unassigned ({totalUnassigned})
              </Button>
            </>
          }
        />

        {/* Category Tabs */}
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {CATEGORY_FLOOR_ORDER.map((catId) => {
            const c = categoryById(catId);
            const slotsInCat = (data?.slots ?? []).filter((s) => s.category_id === catId);
            const placedInCat = slotsInCat.reduce((sum, s) => sum + (positionsBySlot.get(s.id)?.length ?? 0), 0);
            const unassignedInCat = (data?.unassigned_teams ?? []).filter((t) => t.project?.category_id === catId).length;
            const active = activeCategoryId === catId;
            const Icon = c.icon;
            return (
              <button
                key={catId}
                type="button"
                onClick={() => {
                  setActiveCategoryId(catId);
                  setSelectedSlotId(null);
                  setSwapSource(null);
                }}
                className={cn(
                  "flex items-center justify-between rounded-xl border p-4 text-left transition-all",
                  active ? "border-royal bg-royal-50/60 ring-2 ring-royal/20" : "bg-white hover:border-slate-300",
                )}
              >
                <div className="flex items-center gap-3">
                  <span className={cn("flex h-10 w-10 items-center justify-center rounded-xl", c.tint)}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-bold text-navy">{c.short}</p>
                    <p className="text-xs text-slate-500">{unassignedInCat} unassigned</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm font-extrabold text-navy">{placedInCat}/{CATEGORY_CAPACITY}</p>
                  <p className="text-[11px] text-slate-400">{SLOTS_PER_CATEGORY} blocks</p>
                </div>
              </button>
            );
          })}
        </div>

        {swapSource && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>
              <ArrowLeftRight className="mr-1.5 inline h-4 w-4" />
              Swapping <b>{swapSource.location_code}</b> ({swapSource.team?.name}). Click <b>Swap here</b> on any other occupied position in {activeCategory.short}.
            </span>
            <Button size="sm" variant="outline" onClick={() => setSwapSource(null)}>Cancel swap</Button>
          </div>
        )}

        <div className="grid gap-6 xl:grid-cols-[290px_1fr_380px]">
          {/* Left: Unassigned Teams List (Drag Source) */}
          <Card className="flex flex-col">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center justify-between text-base">
                <span>Unassigned ({activeCategory.short})</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">{categoryUnassigned.length}</span>
              </CardTitle>
              <CardDescription>Drag a team onto a block or position, or click Assign inside a slot.</CardDescription>
              <SearchInput value={unassignedSearch} onChange={setUnassignedSearch} placeholder="Search unassigned…" className="mt-2 sm:w-full" />
            </CardHeader>
            <CardContent className="flex-1 space-y-2 overflow-y-auto max-h-[560px] scrollbar-thin">
              {categoryUnassigned.length === 0 ? (
                <EmptyState icon={CheckCircle2} title="All placed!" description={`No unassigned ${activeCategory.short} teams in ${edition}.`} />
              ) : (
                categoryUnassigned.map((team) => (
                  <div
                    key={team.id}
                    draggable
                    onDragStart={(e) => {
                      setDragTeamId(team.id);
                      e.dataTransfer.setData("text/plain", team.id);
                    }}
                    onDragEnd={() => {
                      setDragTeamId(null);
                      setDragOverSlotId(null);
                      setDragOverPosKey(null);
                    }}
                    className="group flex cursor-grab items-start gap-2 rounded-xl border bg-white p-3 transition-all hover:border-royal hover:shadow-sm active:cursor-grabbing"
                  >
                    <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 group-hover:text-royal" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-navy">{team.name}</p>
                      <p className="truncate text-xs text-slate-500">{team.project?.title}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        {team.registration_id} · {leaderOf(team)?.student?.department ?? "Team"}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Center: 2-Block Category Floor-Plan Rectangle */}
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Layers className="h-5 w-5 text-royal" /> {activeCategory.name} Floor Plan ({SLOTS_PER_CATEGORY} Blocks &times; {SLOT_CAPACITY} Projects)
                  </CardTitle>
                  <CardDescription>Block 1 and Block 2 each hold up to {SLOT_CAPACITY} projects. Click a block to inspect positions, or drop a team directly onto a block.</CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border border-slate-300 bg-slate-50" /> Empty</span>
                  <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border border-royal/40 bg-royal-50" /> Partly filled</span>
                  <span className="flex items-center gap-1"><span className="h-3 w-3 rounded border border-amber-400 bg-amber-100" /> Full (10/10)</span>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {categorySlots.map((slot) => {
                  const occ = positionsBySlot.get(slot.id) ?? [];
                  const count = occ.length;
                  const isFull = count >= slot.capacity;
                  const isEmpty = count === 0;
                  const isSelected = selectedSlot?.id === slot.id;
                  const isDropTarget = dragOverSlotId === slot.id;

                  return (
                    <div
                      key={slot.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedSlotId(slot.id)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setSelectedSlotId(slot.id); }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverSlotId !== slot.id) setDragOverSlotId(slot.id);
                      }}
                      onDragLeave={() => setDragOverSlotId(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const tid = e.dataTransfer.getData("text/plain") || dragTeamId;
                        setDragOverSlotId(null);
                        if (tid) void assignTeam(slot.id, tid);
                      }}
                      className={cn(
                        "flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition-all cursor-pointer",
                        isEmpty && "border-dashed border-slate-300 bg-slate-50/70 hover:border-slate-400",
                        !isEmpty && !isFull && "border-royal/30 bg-royal-50/50 hover:border-royal",
                        isFull && "border-amber-400 bg-amber-50/80 hover:border-amber-500",
                        isSelected && "ring-2 ring-navy ring-offset-2",
                        isDropTarget && "scale-[1.01] border-teal bg-teal-50/70",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-lg font-extrabold text-navy">{slot.code}</span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 font-mono text-xs font-bold",
                            isFull ? "bg-amber-200 text-amber-900" : isEmpty ? "bg-slate-200 text-slate-600" : "bg-royal text-white",
                          )}
                        >
                          {count}/{slot.capacity}
                        </span>
                      </div>

                      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/80">
                        <div
                          className={cn("h-full transition-all", isFull ? "bg-amber-500" : "bg-royal")}
                          style={{ width: `${(count / slot.capacity) * 100}%` }}
                        />
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs">
                        <span className={cn("font-medium", isFull ? "text-amber-800" : "text-slate-600")}>
                          {isFull ? "Slot Full (10/10)" : isEmpty ? "Empty block" : `${slot.capacity - count} free position${slot.capacity - count > 1 ? "s" : ""}`}
                        </span>
                        <span className="font-semibold text-royal">Inspect →</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Right: 10-Position Slot Inspector */}
          <Card className="h-fit">
            <CardHeader className="border-b pb-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 font-mono text-lg">
                    <MapPin className="h-5 w-5 text-royal" />
                    {selectedSlot ? `Slot ${selectedSlot.code}` : "Select a Slot"}
                  </CardTitle>
                  <CardDescription>
                    {selectedSlot
                      ? `${(positionsBySlot.get(selectedSlot.id) ?? []).length} of 10 positions filled`
                      : "Click any block in the 2×4 grid."}
                  </CardDescription>
                </div>
                {selectedSlot && <CategoryBadge categoryId={selectedSlot.category_id} />}
              </div>
            </CardHeader>
            <CardContent className="divide-y p-0">
              {selectedSlot &&
                selectedSlotPositions.map(({ posNum, occupied }) => {
                  const locCode = formatLocationCode(selectedSlot.code, posNum);
                  const posKey = `${selectedSlot.id}-${posNum}`;
                  const isSwapSelected = swapSource?.id === occupied?.id;
                  const isDragHover = dragOverPosKey === posKey;

                  return (
                    <div
                      key={posNum}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverPosKey !== posKey) setDragOverPosKey(posKey);
                      }}
                      onDragLeave={() => setDragOverPosKey(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        const tid = e.dataTransfer.getData("text/plain") || dragTeamId;
                        setDragOverPosKey(null);
                        if (tid) void assignTeam(selectedSlot.id, tid, posNum);
                      }}
                      className={cn(
                        "flex items-center justify-between gap-2 px-4 py-3 transition-colors",
                        isSwapSelected && "bg-amber-50",
                        isDragHover && "bg-teal-50",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={cn(
                            "flex h-8 w-14 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold",
                            occupied ? "bg-navy text-white" : "border border-dashed border-slate-300 bg-slate-50 text-slate-400",
                          )}
                        >
                          {locCode}
                        </span>
                        {occupied?.team ? (
                          <div
                            draggable
                            onDragStart={(e) => {
                              setDragTeamId(occupied.team_id);
                              e.dataTransfer.setData("text/plain", occupied.team_id);
                            }}
                            className="min-w-0 cursor-grab active:cursor-grabbing"
                          >
                            <p className="truncate text-sm font-semibold text-navy">{occupied.team.name}</p>
                            <p className="truncate text-[11px] text-slate-500">
                              {occupied.team.project?.title ?? occupied.team.registration_id}
                            </p>
                          </div>
                        ) : (
                          <span className="text-sm font-medium text-slate-400">Free</span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {occupied ? (
                          <>
                            <Button
                              size="sm"
                              variant={isSwapSelected ? "default" : "ghost"}
                              className="h-7 px-2 text-xs"
                              onClick={() => void handleSwapClick(occupied)}
                              disabled={busy}
                              title="Swap with another team"
                            >
                              <ArrowLeftRight className="h-3.5 w-3.5" />
                              {swapSource && !isSwapSelected ? "Swap here" : ""}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-slate-600"
                              onClick={() => openMoveDialog(occupied)}
                              disabled={busy}
                              title="Move team"
                              aria-label="Move team"
                            >
                              <MoveRight className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-red-600 hover:bg-red-50"
                              onClick={() => void clearPosition(occupied)}
                              disabled={busy}
                              title="Clear position"
                              aria-label="Clear position"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            disabled={categoryUnassigned.length === 0 || busy}
                            onClick={() => {
                              setAssignModalPos({ slot: selectedSlot, posNum });
                              setAssignTeamId(categoryUnassigned[0]?.id ?? "");
                            }}
                          >
                            <Plus className="h-3.5 w-3.5" /> Assign
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* PRINTABLE FLOOR PLAN PER CATEGORY */}
      <div className="hidden print:block p-4">
        <div className="mb-4 border-b pb-3">
          <h1 className="text-2xl font-extrabold text-navy">
            TechManjari {edition} · {activeCategory.name} Floor Plan
          </h1>
          <p className="text-sm text-slate-600">
            {categorySlots.length} Blocks ({categorySlots.map((s) => s.code).join(", ")}) · Capacity: {SLOT_CAPACITY} projects per block ({categorySlots.length * SLOT_CAPACITY} total)
          </p>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {categorySlots.map((slot) => {
            const occ = positionsBySlot.get(slot.id) ?? [];
            return (
              <div key={slot.id} className="break-inside-avoid rounded-lg border border-slate-300 p-3">
                <div className="mb-2 flex items-center justify-between border-b pb-1">
                  <span className="font-mono text-base font-bold">{slot.code}</span>
                  <span className="font-mono text-xs font-semibold">{occ.length}/10</span>
                </div>
                <ol className="space-y-1 text-xs">
                  {Array.from({ length: 10 }, (_, idx) => {
                    const posNum = idx + 1;
                    const p = occ.find((x) => x.position_number === posNum);
                    return (
                      <li key={posNum} className="flex items-center gap-2">
                        <span className="w-16 font-mono font-semibold text-slate-600">{formatLocationCode(slot.code, posNum)}</span>
                        <span className={p?.team ? "font-medium text-slate-900" : "text-slate-400"}>
                          {p?.team ? `${p.team.name} (${p.team.registration_id})` : "Free"}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            );
          })}
        </div>
      </div>

      {/* Quick Assign Dialog */}
      <Dialog open={!!assignModalPos} onOpenChange={(o) => !o && setAssignModalPos(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Assign Team to {assignModalPos && formatLocationCode(assignModalPos.slot.code, assignModalPos.posNum)}
            </DialogTitle>
            <DialogDescription>Only unassigned {activeCategory.name} teams for TechManjari {edition} can be placed here.</DialogDescription>
          </DialogHeader>
          {categoryUnassigned.length === 0 ? (
            <EmptyState icon={Users} title="No unassigned teams in this category" />
          ) : (
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700" htmlFor="assign-team-sel">Select Team</label>
              <Select id="assign-team-sel" value={assignTeamId} onChange={(e) => setAssignTeamId(e.target.value)}>
                {categoryUnassigned.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.registration_id}) – {t.project?.title}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignModalPos(null)}>Cancel</Button>
            {assignModalPos && categoryUnassigned.length > 0 && (
              <Button loading={busy} onClick={() => void assignTeam(assignModalPos.slot.id, assignTeamId, assignModalPos.posNum)}>
                Assign Position
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move Team Dialog */}
      <Dialog open={!!moveSource} onOpenChange={(o) => !o && setMoveSource(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move {moveSource?.team?.name}</DialogTitle>
            <DialogDescription>
              Currently at {moveSource?.location_code}. Choose a target slot and free position in {activeCategory.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-slate-700" htmlFor="move-slot">Target Slot</label>
              <Select
                id="move-slot"
                className="mt-1.5"
                value={moveTargetSlotId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setMoveTargetSlotId(sid);
                  const occ = new Set((positionsBySlot.get(sid) ?? []).map((p) => p.position_number));
                  const freePos = Array.from({ length: 10 }, (_, i) => i + 1).find((n) => !occ.has(n)) ?? 1;
                  setMoveTargetPos(String(freePos));
                }}
              >
                {categorySlots.map((s) => {
                  const cnt = (positionsBySlot.get(s.id) ?? []).length;
                  return (
                    <option key={s.id} value={s.id}>
                      {s.code} ({cnt}/10)
                    </option>
                  );
                })}
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium text-slate-700" htmlFor="move-pos">Position (1–10)</label>
              <Select id="move-pos" className="mt-1.5" value={moveTargetPos} onChange={(e) => setMoveTargetPos(e.target.value)}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
                  const taken = (positionsBySlot.get(moveTargetSlotId) ?? []).some((p) => p.position_number === n);
                  return (
                    <option key={n} value={n} disabled={taken}>
                      Position {String(n).padStart(2, "0")} {taken ? "(Occupied)" : "(Free)"}
                    </option>
                  );
                })}
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoveSource(null)}>Cancel</Button>
            {moveSource && (
              <Button loading={busy} onClick={() => void assignTeam(moveTargetSlotId, moveSource.team_id, Number(moveTargetPos))}>
                Move Team
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
