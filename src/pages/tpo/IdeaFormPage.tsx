import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Save, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, InfoRow, LoadingScreen, PageHeader, StatusBadge } from "@/components/common/misc";
import { useAuth } from "@/contexts/AuthContext";
import { CATEGORIES } from "@/lib/constants";
import { supabase } from "@/lib/supabase";
import { ideaSchema, type IdeaForm } from "@/lib/validation";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { cn, fmtDate } from "@/lib/utils";
import type { ProjectIdea } from "@/types/database";

export default function IdeaFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { profile } = useAuth();
  const existing = useQuery(async () => (id ? (unwrap(await supabase.from("project_ideas").select("*, creator:users!project_ideas_created_by_fkey(full_name)").eq("id", id).maybeSingle()) as ProjectIdea | null) : null), [id]);

  const { register, handleSubmit, reset, watch, setValue, formState: { errors, isSubmitting } } = useForm<IdeaForm>({
    resolver: zodResolver(ideaSchema),
    defaultValues: { title: "", category_id: 0, abstract: "", uniqueness: "", status: "DRAFT", is_featured: false },
  });
  useEffect(() => {
    if (existing.data) {
      const e = existing.data;
      reset({ title: e.title, category_id: e.category_id, abstract: e.abstract, uniqueness: e.uniqueness, status: e.status, is_featured: e.is_featured });
    }
  }, [existing.data, reset]);

  const save = (status: "DRAFT" | "PUBLISHED") => handleSubmit(async (v) => {
    const payload = { ...v, status };
    const res = editing
      ? await supabase.from("project_ideas").update(payload).eq("id", id!)
      : await supabase.from("project_ideas").insert({ ...payload, created_by: profile!.id });
    if (res.error) return toast.error(res.error.message);
    toast.success(status === "PUBLISHED" ? "Idea published to the public portal" : "Idea saved as draft");
    navigate("/tpo/ideas");
  });

  if (existing.loading) return <LoadingScreen />;
  if (editing && !existing.data) return <p className="text-slate-500">Idea not found.</p>;
  const category = watch("category_id");
  const abstract = watch("abstract") ?? "";

  return (
    <div className="max-w-4xl">
      <PageHeader title={editing ? "Edit Idea" : "Create Idea"} description="Ideas become visible publicly only after publishing."
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Project Ideas", to: "/tpo/ideas" }, { label: editing ? "Edit" : "Create" }]} />
      <form onSubmit={save(watch("status"))} noValidate className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <Card>
          <CardContent className="space-y-5 pt-5">
            <div>
              <Label htmlFor="title">Project Title *</Label>
              <Input id="title" {...register("title")} aria-invalid={!!errors.title} className="mt-1.5" placeholder="e.g. AI-powered crop disease detection" />
              <FieldError message={errors.title?.message} />
            </div>
            <div>
              <Label>Category *</Label>
              <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CATEGORIES.map((c) => (
                  <button type="button" key={c.id} onClick={() => setValue("category_id", c.id, { shouldValidate: true })}
                    className={cn("flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 text-xs font-semibold transition-colors",
                      Number(category) === c.id ? "border-royal bg-royal-50 text-navy" : "border-slate-200 text-slate-600 hover:border-slate-300")}>
                    <c.icon className="h-5 w-5" /> {c.short}
                  </button>
                ))}
              </div>
              <FieldError message={errors.category_id?.message} />
            </div>
            <div>
              <Label htmlFor="abstract">Abstract *</Label>
              <Textarea id="abstract" rows={7} {...register("abstract")} aria-invalid={!!errors.abstract} className="mt-1.5" placeholder="Describe the problem, the proposed solution and expected outcomes." />
              <div className="flex justify-between"><FieldError message={errors.abstract?.message} /><span className="ml-auto mt-1 text-xs text-slate-400">{abstract.length}/5000</span></div>
            </div>
            <div>
              <Label htmlFor="uniqueness">Uniqueness *</Label>
              <Textarea id="uniqueness" rows={4} {...register("uniqueness")} aria-invalid={!!errors.uniqueness} className="mt-1.5" placeholder="What makes this idea novel compared to existing solutions?" />
              <FieldError message={errors.uniqueness?.message} />
            </div>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Publication</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-3">
                <InfoRow label="Status" value={<StatusBadge status={existing.data?.status ?? "DRAFT"} />} />
                <InfoRow label="Date Created" value={fmtDate(existing.data?.created_at ?? new Date().toISOString())} />
                <InfoRow label="Created By" value={existing.data?.creator?.full_name ?? profile?.full_name} />
              </dl>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" {...register("is_featured")} className="h-4 w-4 accent-royal" /> Feature on homepage
              </label>
              <div className="space-y-2 border-t pt-4">
                <Button type="button" variant="teal" className="w-full" loading={isSubmitting} onClick={save("PUBLISHED")}><Send /> {existing.data?.status === "PUBLISHED" ? "Save & keep published" : "Save & publish"}</Button>
                <Button type="button" variant="outline" className="w-full" disabled={isSubmitting} onClick={save("DRAFT")}><Save /> {existing.data?.status === "PUBLISHED" ? "Save & unpublish" : "Save as draft"}</Button>
                <Button type="button" variant="ghost" className="w-full" onClick={() => navigate("/tpo/ideas")}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
