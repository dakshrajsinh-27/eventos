import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, Award, BadgeCheck, Hourglass, Lightbulb, MapPin, MessageSquareText, Plus, Ticket, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, LocationBadge, PageHeader, StatCard, StatusBadge } from "@/components/common/misc";
import { useAuth } from "@/contexts/AuthContext";
import { useEdition } from "@/contexts/EditionContext";
import { rpc } from "@/lib/supabase";
import { fetchTeams, leaderOf } from "@/lib/queries";
import { useQuery } from "@/hooks/useQuery";
import { SLOTS_PER_CATEGORY, SLOT_CAPACITY, STATUS_META, TOTAL_VENUE_CAPACITY } from "@/lib/constants";
import { fmtDate } from "@/lib/utils";

interface Stats {
  total_ideas: number; published_ideas: number; total_teams: number; total_students: number; assigned_mentors: number;
  total_mentors: number; pending_registrations: number; pending_member_requests: number; pending_mentor_reviews: number;
  awaiting_final: number; approved_projects: number; unassigned_teams: number;
  placed_teams?: number; total_visitors?: number; total_visitor_passes?: number; school_students?: number; total_judges?: number;
  by_category: { name: string; slug: string; ideas: number; teams: number }[];
  registration_stats: { status: string; count: number }[];
  approval_stats: { status: string; count: number }[];
  monthly_registrations: { month: string; teams: number }[];
}

// validated 2-series pair (royal / teal) + status colours that always ship with labels
const SERIES = { ideas: "#2563EB", teams: "#0D9488" };
const REG_COLORS: Record<string, string> = { PENDING: "#D97706", APPROVED: "#059669", REJECTED: "#DC2626" };
const axis = { stroke: "#94A3B8", fontSize: 12, tickLine: false, axisLine: false } as const;

export default function TpoDashboard() {
  const { profile } = useAuth();
  const { edition } = useEdition();
  const stats = useQuery(() => rpc<Stats>("tpo_dashboard_stats", { p_edition: edition }), [edition]);
  const teams = useQuery(() => fetchTeams(edition), [edition]);
  const s = stats.data;
  const recent = (teams.data ?? []).slice(0, 5);

  return (
    <div>
      <PageHeader title={`Welcome, ${profile?.full_name.split(" ")[0] ?? "TPO"}`} description={`TechManjari ${edition} · Overview of ideas, teams, venue slots, mentors, judges and visitors.`}
        actions={<>
          <Button asChild variant="outline"><Link to="/tpo/venue"><MapPin /> Floor Plan</Link></Button>
          <Button asChild variant="outline"><Link to="/tpo/mentors/new"><UserPlus /> Add Mentor</Link></Button>
          <Button asChild><Link to="/tpo/ideas/new"><Plus /> Create Idea</Link></Button>
        </>} />

      {stats.error && <div className="mb-6"><ErrorState message={stats.error} onRetry={stats.reload} /></div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Project Ideas" value={s?.total_ideas} hint={`${s?.published_ideas ?? 0} published`} icon={Lightbulb} tone="royal" to="/tpo/ideas" loading={stats.loading} />
        <StatCard label={`Teams (${edition})`} value={s?.total_teams} hint={`${s?.placed_teams ?? 0} placed on floor`} icon={Users} tone="teal" to="/tpo/teams" loading={stats.loading} />
        <StatCard label="Venue Slots Filled" value={`${s?.placed_teams ?? 0} / ${TOTAL_VENUE_CAPACITY}`} hint={`${SLOTS_PER_CATEGORY * 4} blocks · max ${SLOT_CAPACITY} per block`} icon={MapPin} tone="navy" to="/tpo/venue" loading={stats.loading} />
        <StatCard label="Active Judges" value={s?.total_judges} hint="View marksheet & rankings" icon={Award} tone="violet" to="/tpo/judges" loading={stats.loading} />
        <StatCard label="Pending Registrations" value={s?.pending_registrations} icon={Hourglass} tone="amber" to="/tpo/teams?status=PENDING" loading={stats.loading} />
        <StatCard label="Assigned Mentors" value={s?.assigned_mentors} hint={`${s?.total_mentors ?? 0} active · ${s?.unassigned_teams ?? 0} teams need mentor`} icon={MessageSquareText} tone="slate" to="/tpo/assign-mentors" loading={stats.loading} />
        <StatCard label="Total Visitors (incl. Students)" value={s?.total_visitors} hint={`${s?.total_visitor_passes ?? 0} passes · ${s?.school_students ?? 0} students`} icon={Ticket} tone="rose" to="/tpo/visitors" loading={stats.loading} />
        <StatCard label="Final Approved Projects" value={s?.approved_projects} hint={`${s?.awaiting_final ?? 0} awaiting final`} icon={BadgeCheck} tone="emerald" to="/tpo/final-approvals" loading={stats.loading} />
      </div>

      {!!s?.pending_member_requests && (
        <Link to="/tpo/member-requests" className="mt-4 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800 hover:bg-amber-100">
          <span><b>{s.pending_member_requests}</b> additional member request{s.pending_member_requests > 1 ? "s" : ""} awaiting your decision</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <ChartCard title="Projects by category" description="Ideas created vs teams registered" loading={stats.loading}>
          <BarChart data={s?.by_category} barGap={2} margin={{ left: -16, right: 8 }}>
            <CartesianGrid vertical={false} stroke="#EEF2F7" />
            <XAxis dataKey="name" {...axis} tickFormatter={(v: string) => (v === "Artificial Intelligence" ? "AI" : v)} />
            <YAxis allowDecimals={false} {...axis} />
            <Tooltip cursor={{ fill: "#F1F5F9" }} contentStyle={tooltipStyle} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="ideas" name="Ideas" fill={SERIES.ideas} radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar dataKey="teams" name="Teams" fill={SERIES.teams} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Monthly team registrations" description="Last 6 months" loading={stats.loading}>
          <LineChart data={s?.monthly_registrations} margin={{ left: -16, right: 12, top: 8 }}>
            <CartesianGrid vertical={false} stroke="#EEF2F7" />
            <XAxis dataKey="month" {...axis} />
            <YAxis allowDecimals={false} {...axis} />
            <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "#CBD5E1" }} />
            <Line type="monotone" dataKey="teams" name="Teams registered" stroke={SERIES.ideas} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: "#fff" }} activeDot={{ r: 6 }} />
          </LineChart>
        </ChartCard>

        <ChartCard title="Team registration statistics" description="Registration review status" loading={stats.loading}>
          <BarChart data={s?.registration_stats.map((r) => ({ ...r, label: STATUS_META[r.status]?.label ?? r.status }))} layout="vertical" margin={{ left: 8, right: 24 }}>
            <CartesianGrid horizontal={false} stroke="#EEF2F7" />
            <XAxis type="number" allowDecimals={false} {...axis} />
            <YAxis type="category" dataKey="label" width={80} {...axis} />
            <Tooltip cursor={{ fill: "#F1F5F9" }} contentStyle={tooltipStyle} />
            <Bar dataKey="count" name="Teams" radius={[0, 4, 4, 0]} maxBarSize={26} label={{ position: "right", fill: "#475569", fontSize: 12 }}>
              {s?.registration_stats.map((r) => <Cell key={r.status} fill={REG_COLORS[r.status]} />)}
            </Bar>
          </BarChart>
        </ChartCard>

        <ChartCard title="Project approval statistics" description="Where every project stands in the workflow" loading={stats.loading}>
          <BarChart data={s?.approval_stats.map((r) => ({ ...r, label: STATUS_META[r.status]?.label ?? r.status }))} layout="vertical" margin={{ left: 8, right: 24 }}>
            <CartesianGrid horizontal={false} stroke="#EEF2F7" />
            <XAxis type="number" allowDecimals={false} {...axis} />
            <YAxis type="category" dataKey="label" width={150} {...axis} />
            <Tooltip cursor={{ fill: "#F1F5F9" }} contentStyle={tooltipStyle} />
            <Bar dataKey="count" name="Projects" fill={SERIES.ideas} radius={[0, 4, 4, 0]} maxBarSize={22} label={{ position: "right", fill: "#475569", fontSize: 12 }} />
          </BarChart>
        </ChartCard>
      </div>

      <Card className="mt-6">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div><CardTitle>Recent registrations</CardTitle><CardDescription>Latest teams to register</CardDescription></div>
          <Button asChild variant="ghost" size="sm"><Link to="/tpo/teams">View all <ArrowRight /></Link></Button>
        </CardHeader>
        <CardContent className="divide-y p-0">
          {teams.loading && <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>}
          {!teams.loading && recent.length === 0 && <p className="p-6 text-center text-sm text-slate-500">No teams have registered yet.</p>}
          {recent.map((t) => (
            <Link key={t.id} to={`/tpo/teams/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-800">{t.name} <span className="font-mono text-xs font-normal text-slate-400">{t.registration_id}</span></p>
                <p className="truncate text-sm text-slate-500">{t.project?.title} · {leaderOf(t)?.student.full_name}</p>
              </div>
              <LocationBadge location={t.slot_position?.location_code} />
              <span className="text-xs text-slate-400">{fmtDate(t.submitted_at)}</span>
              <StatusBadge status={t.registration_status} />
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

const tooltipStyle = { borderRadius: 10, border: "1px solid #E2E8F0", boxShadow: "0 8px 24px -12px rgba(20,33,61,.25)", fontSize: 12 };

function ChartCard({ title, description, loading, children }: { title: string; description: string; loading: boolean; children: React.ReactElement }) {
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader>
      <CardContent className="h-72">
        {loading ? <Skeleton className="h-full w-full" /> : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}
      </CardContent>
    </Card>
  );
}
