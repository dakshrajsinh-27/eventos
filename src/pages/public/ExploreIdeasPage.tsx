import { useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Lightbulb } from "lucide-react";
import { IdeaCard } from "@/components/common/IdeaCard";
import { CardGridSkeleton, EmptyState, ErrorState, FilterChips, Pagination, SearchInput } from "@/components/common/misc";
import { Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { CATEGORIES, categoryBySlug } from "@/lib/constants";
import { supabase, rpc } from "@/lib/supabase";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { useTable } from "@/hooks/useTable";
import type { ProjectIdea } from "@/types/database";

export default function ExploreIdeasPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const category = categoryBySlug(slug);
  const ideas = useQuery(async () => unwrap(await supabase.from("project_ideas").select("*").eq("status", "PUBLISHED")) as ProjectIdea[]);
  const registeredQuery = useQuery(() => rpc<string[]>("get_registered_idea_ids"));
  const registeredSet = useMemo(() => new Set(registeredQuery.data ?? []), [registeredQuery.data]);

  const filter = useMemo(() => (i: ProjectIdea) => (category ? i.category_id === category.id : true), [category]);
  const t = useTable(ideas.data, {
    searchKeys: [(i) => i.title, (i) => i.abstract, (i) => i.uniqueness],
    sorters: { newest: (i) => i.published_at ?? i.created_at, title: (i) => i.title },
    defaultSort: "newest",
    defaultDir: "desc",
    pageSize: 9,
    filter,
  });

  const sortValue = t.sortKey === "title" ? (t.dir === "asc" ? "title" : "title-desc") : t.dir === "desc" ? "newest" : "oldest";
  const onSort = (v: string) => {
    if (v === "newest") { t.setSortKey("newest"); t.setDir("desc"); }
    if (v === "oldest") { t.setSortKey("newest"); t.setDir("asc"); }
    if (v === "title") { t.setSortKey("title"); t.setDir("asc"); }
    if (v === "title-desc") { t.setSortKey("title"); t.setDir("desc"); }
  };
  const counts = (id?: number) => (ideas.data ?? []).filter((i) => (id ? i.category_id === id : true)).length;

  return (
    <div>
      <section className={`hero-grid bg-navy text-white`}>
        <div className="container py-14">
          <p className="text-sm font-semibold text-teal-100">{category ? "Category" : "Public Idea Discovery"}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{category ? `${category.name} Ideas` : "Explore Project Ideas"}</h1>
          <p className="mt-2 max-w-2xl text-slate-300">{category ? category.description : "Browse every published idea, filter by category and register your team for the one that inspires you."}</p>
        </div>
      </section>
      <div className="container py-10">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterChips
            value={category?.slug ?? "all"}
            onChange={(v) => { t.resetPage(); navigate(v === "all" ? "/ideas" : `/ideas/category/${v}`); }}
            options={[{ value: "all", label: "All", count: counts() }, ...CATEGORIES.map((c) => ({ value: c.slug, label: c.short, count: counts(c.id) }))]}
          />
          <div className="flex gap-2">
            <SearchInput value={t.search} onChange={t.setSearch} placeholder="Search ideas…" />
            <Select value={sortValue} onChange={(e) => onSort(e.target.value)} className="w-40" aria-label="Sort ideas">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="title">Title A–Z</option>
              <option value="title-desc">Title Z–A</option>
            </Select>
          </div>
        </div>

        {ideas.loading ? <CardGridSkeleton /> : ideas.error ? <ErrorState message={ideas.error} onRetry={ideas.reload} /> : t.total === 0 ? (
          <EmptyState icon={Lightbulb} title="No ideas match your filters" description="Try a different search term or category."
            action={<Button asChild variant="outline"><Link to="/ideas" onClick={() => t.setSearch("")}>Clear filters</Link></Button>} />
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {t.rows.map((i) => <IdeaCard key={i.id} idea={i} registered={registeredSet.has(i.id)} />)}
            </div>
            <div className="mt-6 rounded-xl border bg-white"><Pagination page={t.page} pages={t.pages} total={t.total} onPage={t.setPage} /></div>
          </>
        )}
      </div>
    </div>
  );
}
