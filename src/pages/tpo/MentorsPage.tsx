import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, MailPlus, MoreHorizontal, Pencil, Power, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { EmptyState, ErrorState, PageHeader, Pagination, SearchInput, SortTH, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { callFunction, isSupabaseConfigured, supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { errorMessage } from "@/lib/utils";
import type { MentorProfile } from "@/types/database";

type Row = MentorProfile & { teams: number };

export default function MentorsPage() {
  const navigate = useNavigate();
  const [active, setActive] = useState("all");
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const q = useQuery(async () => {
    const [m, a] = await Promise.all([
      supabase.from("mentor_profiles").select("*").order("created_at", { ascending: false }).then(unwrap),
      supabase.from("mentor_assignments").select("mentor_id").eq("status", "ACTIVE").then(unwrap),
    ]);
    const load = new Map<string, number>();
    (a as { mentor_id: string }[]).forEach((x) => load.set(x.mentor_id, (load.get(x.mentor_id) ?? 0) + 1));
    return (m as MentorProfile[]).map((x) => ({ ...x, teams: load.get(x.id) ?? 0 })) as Row[];
  });
  const filter = useMemo(() => (m: Row) => active === "all" || (active === "active" ? m.is_active : !m.is_active), [active]);
  const t = useTable(q.data, {
    searchKeys: [(m) => m.full_name, (m) => m.official_email, (m) => m.employee_id, (m) => m.department, (m) => m.specialization],
    sorters: { name: (m) => m.full_name, dept: (m) => m.department, teams: (m) => m.teams },
    defaultSort: "name", defaultDir: "asc", filter,
  });

  const resend = async (m: Row) => {
    try {
      const res = await callFunction<{ email_sent?: boolean; email_error?: string }>("mentor-admin", { action: "resend_invite", mentor_id: m.id });
      if (isSupabaseConfigured || res.email_sent) {
        toast.success(`Activation email sent to ${m.official_email}`);
      } else {
        toast.warning(`Mentor account invited (${m.official_email}), but email was not sent: ${res.email_error || "Configure SMTP_USER/SMTP_PASS in your server environment variables"}`);
      }
      void q.reload();
    } catch (e) { toast.error(errorMessage(e)); }
  };
  const toggle = (m: Row) => setConfirm({
    title: m.is_active ? `Deactivate ${m.full_name}?` : `Reactivate ${m.full_name}?`,
    description: m.is_active ? "The mentor will be signed out and lose access to the Mentor Portal and all assigned projects until reactivated." : "The mentor will regain access to the Mentor Portal.",
    confirmLabel: m.is_active ? "Deactivate" : "Reactivate", variant: m.is_active ? "destructive" : "teal",
    successMessage: m.is_active ? "Mentor deactivated" : "Mentor reactivated",
    onConfirm: async () => { await callFunction("mentor-admin", { action: "set_active", mentor_id: m.id, active: !m.is_active }); void q.reload(); },
  });

  return (
    <div>
      <PageHeader title="Mentor Management" description="Add faculty mentors and manage their accounts." crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Mentors" }]}
        actions={<Button asChild><Link to="/tpo/mentors/new"><UserPlus /> Add Mentor</Link></Button>} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row">
          <SearchInput value={t.search} onChange={t.setSearch} placeholder="Name, email, employee ID…" />
          <Select value={active} onChange={(e) => { setActive(e.target.value); t.resetPage(); }} className="sm:w-40" aria-label="Status filter">
            <option value="all">All mentors</option><option value="active">Active</option><option value="inactive">Deactivated</option>
          </Select>
        </div>
        {q.loading ? <TableSkeleton cols={6} /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={GraduationCap} title="No mentors yet" action={<Button asChild><Link to="/tpo/mentors/new"><UserPlus /> Add Mentor</Link></Button>} /></div>
        ) : (
          <>
            <Table>
              <THead><TR>
                <SortTH label="Mentor" k="name" {...t} onSort={t.toggleSort} />
                <TH>Employee ID</TH>
                <SortTH label="Department" k="dept" {...t} onSort={t.toggleSort} />
                <TH>Designation</TH><TH>Specialization</TH><TH>Contact</TH>
                <SortTH label="Teams" k="teams" {...t} onSort={t.toggleSort} />
                <TH>Account</TH><TH className="text-right">Actions</TH>
              </TR></THead>
              <TBody>
                {t.rows.map((m) => (
                  <TR key={m.id} className={m.is_active ? "" : "opacity-60"}>
                    <TD><p className="font-semibold text-slate-900">{m.full_name}</p><p className="text-xs text-slate-500">{m.official_email}</p></TD>
                    <TD className="font-mono text-xs">{m.employee_id}</TD>
                    <TD>{m.department}</TD><TD>{m.designation}</TD><TD>{m.specialization}</TD>
                    <TD className="whitespace-nowrap">{m.contact_number}</TD>
                    <TD className="font-semibold">{m.teams}</TD>
                    <TD>{m.is_active ? <StatusBadge status={m.account_status} /> : <Badge variant="muted">Deactivated</Badge>}</TD>
                    <TD className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {m.is_active && m.account_status !== "ACTIVE" && (
                          <Button size="sm" variant="outline" onClick={() => resend(m)}>
                            <MailPlus /> {m.account_status === "NOT_INVITED" ? "Send invite" : "Resend"}
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="Actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => navigate(`/tpo/mentors/${m.id}/edit`)}><Pencil /> Edit details</DropdownMenuItem>
                            {m.is_active && m.account_status !== "ACTIVE" && <DropdownMenuItem onSelect={() => resend(m)}><MailPlus /> {m.account_status === "NOT_INVITED" ? "Send activation link" : "Resend activation link"}</DropdownMenuItem>}
                            <DropdownMenuItem onSelect={() => toggle(m)} className={m.is_active ? "text-red-600 focus:bg-red-50" : ""}><Power /> {m.is_active ? "Deactivate" : "Reactivate"}</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} />
          </>
        )}
      </Card>
      <ConfirmDialog options={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
