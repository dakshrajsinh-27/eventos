import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lightbulb, MoreHorizontal, Pencil, Plus, Star, StarOff, Trash2, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CategoryBadge, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, SortTH, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { ConfirmDialog, type ConfirmOptions } from "@/components/common/ConfirmDialog";
import { CATEGORIES } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import { fmtDate } from "@/lib/utils";
import type { ProjectIdea } from "@/types/database";
import { toast } from "sonner";

export default function ManageIdeasPage() {
  const navigate = useNavigate();
  const [cat, setCat] = useState("all");
  const [status, setStatus] = useState("all");
  const [confirm, setConfirm] = useState<ConfirmOptions | null>(null);
  const q = useQuery(async () =>
    unwrap(await supabase.from("project_ideas").select("*, creator:users!project_ideas_created_by_fkey(full_name)").order("created_at", { ascending: false })) as ProjectIdea[]);

  const filter = useMemo(() => (i: ProjectIdea) => (cat === "all" || i.category_id === Number(cat)) && (status === "all" || i.status === status), [cat, status]);
  const t = useTable(q.data, {
    searchKeys: [(i) => i.title, (i) => i.abstract],
    sorters: { title: (i) => i.title, created: (i) => i.created_at, status: (i) => i.status, category: (i) => i.category_id },
    defaultSort: "created", defaultDir: "desc", filter,
  });

  const update = async (id: string, patch: Partial<ProjectIdea>, msg: string) => {
    const { error } = await supabase.from("project_ideas").update(patch).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(msg);
    void q.reload();
  };

  const askDelete = (idea: ProjectIdea) => setConfirm({
    title: "Delete project idea?",
    description: `"${idea.title}" will be permanently deleted. Ideas that teams have registered for cannot be deleted – unpublish them instead.`,
    confirmLabel: "Delete", variant: "destructive", successMessage: "Idea deleted",
    onConfirm: async () => {
      const { error } = await supabase.from("project_ideas").delete().eq("id", idea.id);
      if (error) throw new Error(error.code === "23503" ? "Teams are registered for this idea. Unpublish it instead." : error.message);
      void q.reload();
    },
  });

  return (
    <div>
      <PageHeader title="Manage Project Ideas" description="Create, edit and publish ideas to the public portal."
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Project Ideas" }]}
        actions={<Button asChild><Link to="/tpo/ideas/new"><Plus /> Create Idea</Link></Button>} />
      <Card>
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search ideas…" />
          <div className="flex gap-2">
            <Select value={cat} onChange={(e) => { setCat(e.target.value); t.resetPage(); }} className="w-48" aria-label="Category filter">
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
            <Select value={status} onChange={(e) => { setStatus(e.target.value); t.resetPage(); }} className="w-40" aria-label="Status filter">
              <option value="all">All statuses</option><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option>
            </Select>
          </div>
        </div>
        {q.loading ? <TableSkeleton /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : t.total === 0 ? (
          <div className="p-5"><EmptyState icon={Lightbulb} title="No ideas found" description="Create your first project idea to get started." action={<Button asChild><Link to="/tpo/ideas/new"><Plus /> Create Idea</Link></Button>} /></div>
        ) : (
          <>
            <Table>
              <THead><TR>
                <SortTH label="Project Title" k="title" {...t} onSort={t.toggleSort} />
                <SortTH label="Category" k="category" {...t} onSort={t.toggleSort} />
                <SortTH label="Status" k="status" {...t} onSort={t.toggleSort} />
                <SortTH label="Date Created" k="created" {...t} onSort={t.toggleSort} />
                <TH>Created By</TH><TH className="text-right">Actions</TH>
              </TR></THead>
              <TBody>
                {t.rows.map((i) => (
                  <TR key={i.id}>
                    <TD className="max-w-md">
                      <Link to={`/tpo/ideas/${i.id}/edit`} className="font-semibold text-slate-900 hover:text-royal">{i.title}</Link>
                      {i.is_featured && <Star className="ml-1.5 inline h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-label="Featured" />}
                      <p className="line-clamp-1 text-xs text-slate-500">{i.abstract}</p>
                    </TD>
                    <TD><CategoryBadge categoryId={i.category_id} /></TD>
                    <TD><StatusBadge status={i.status} /></TD>
                    <TD className="whitespace-nowrap">{fmtDate(i.created_at)}</TD>
                    <TD>{i.creator?.full_name ?? "—"}</TD>
                    <TD className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" variant={i.status === "PUBLISHED" ? "outline" : "teal"}
                          onClick={() => update(i.id, { status: i.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" }, i.status === "PUBLISHED" ? "Idea unpublished" : "Idea published")}>
                          {i.status === "PUBLISHED" ? <><EyeOff /> Unpublish</> : <><Eye /> Publish</>}
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" aria-label="More actions"><MoreHorizontal /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => navigate(`/tpo/ideas/${i.id}/edit`)}><Pencil /> Edit</DropdownMenuItem>
                            {i.status === "PUBLISHED" && <DropdownMenuItem onSelect={() => window.open(`/ideas/${i.id}`, "_blank")}><ExternalLink /> View public page</DropdownMenuItem>}
                            <DropdownMenuItem onSelect={() => update(i.id, { is_featured: !i.is_featured }, i.is_featured ? "Removed from featured" : "Marked as featured")}>
                              {i.is_featured ? <><StarOff /> Unfeature</> : <><Star /> Feature on homepage</>}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-red-600 focus:bg-red-50" onSelect={() => askDelete(i)}><Trash2 /> Delete</DropdownMenuItem>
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
