import { useState } from "react";
import { toast } from "sonner";
import { Camera, CheckCircle2, Clock, ImagePlus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorState, LoadingScreen, LocationBadge, PageHeader } from "@/components/common/misc";
import { FEST_DAYS } from "@/lib/constants";
import { compressImageToDataUrl, dataUrlToBlob } from "@/lib/imageUtils";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { cn, errorMessage, fmtDate } from "@/lib/utils";
import type { DailyUpload } from "@/types/database";

interface BoardTeam {
  id: string;
  name: string;
  registration_id: string;
  edition_year: number;
  project_title: string;
  location_code: string | null;
  mentor_name: string | null;
}

interface BoardData {
  uploads: DailyUpload[];
  teams: BoardTeam[];
}

export default function TeamDailyUploadsPage() {
  const q = useQuery(() => rpc<BoardData>("get_daily_uploads_board", { p_edition: 2027 }));
  const [selectedDay, setSelectedDay] = useState<1 | 2 | 3 | 4>(1);
  const [caption, setCaption] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState<DailyUpload | null>(null);

  const team = q.data?.teams[0];
  const uploads = q.data?.uploads ?? [];

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setPreviewUrl(compressed);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!previewUrl) return toast.error("Please choose an image to upload");
    setBusy(true);
    try {
      let imageUrl: string | undefined;
      try {
        const presign = await rpc<{
          provider?: "cloudinary" | "r2" | "postgres";
          r2_enabled: boolean;
          upload_url?: string;
          public_url?: string;
          fields?: Record<string, string>;
        }>("get_daily_upload_url", { p_day: selectedDay });

        if (presign.provider === "cloudinary" && presign.upload_url && presign.fields) {
          const blob = dataUrlToBlob(previewUrl);
          const formData = new FormData();
          formData.append("file", blob, `day-${selectedDay}.jpg`);
          Object.entries(presign.fields).forEach(([k, v]) => formData.append(k, v));
          const cldRes = await fetch(presign.upload_url, { method: "POST", body: formData });
          const cldJson = (await cldRes.json().catch(() => ({}))) as { secure_url?: string };
          if (cldRes.ok && cldJson.secure_url) imageUrl = cldJson.secure_url;
        } else if (presign.r2_enabled && presign.upload_url && presign.public_url) {
          const blob = dataUrlToBlob(previewUrl);
          const putRes = await fetch(presign.upload_url, {
            method: "PUT",
            headers: { "Content-Type": blob.type || "image/jpeg" },
            body: blob,
          });
          if (putRes.ok) imageUrl = presign.public_url;
        }
      } catch {
        /* fallback to server upload / Postgres */
      }

      await rpc("team_upload_daily_image", {
        p_day: selectedDay,
        p_image_url: imageUrl ?? null,
        p_image_data: imageUrl ? null : previewUrl,
        p_caption: caption.trim() || null,
      });
      toast.success(`Day ${selectedDay} progress image uploaded to your mentor!`);
      setPreviewUrl(null);
      setCaption("");
      await q.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await rpc("team_delete_daily_upload", { p_upload_id: id });
      toast.success("Image removed");
      await q.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (q.loading) return <LoadingScreen />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!team) return <EmptyState icon={Camera} title="No team found" description="Register a team to upload daily progress." />;

  const dayUploads = uploads.filter((u) => u.day_number === selectedDay);

  return (
    <div>
      <PageHeader
        title="Daily Image Uploads (Day 1 – Day 4)"
        description={`Upload at least one project progress photo each day for your mentor (${team.mentor_name ?? "Mentor pending"}).`}
        crumbs={[{ label: "Dashboard", to: "/team" }, { label: "Daily Uploads" }]}
        actions={<LocationBadge location={team.location_code} className="px-3 py-1 text-sm" />}
      />

      {/* Day 1-4 Status Selector */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FEST_DAYS.map((d) => {
          const cnt = uploads.filter((u) => u.day_number === d.day).length;
          const active = selectedDay === d.day;
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => setSelectedDay(d.day)}
              className={cn(
                "flex items-center justify-between rounded-xl border p-4 text-left transition-all",
                active ? "border-teal bg-teal-50/60 ring-2 ring-teal/20" : "bg-white hover:border-slate-300",
              )}
            >
              <div>
                <p className="text-sm font-bold text-navy">{d.full}</p>
                <p className="mt-0.5 text-xs text-slate-500">{cnt > 0 ? `${cnt} image${cnt > 1 ? "s" : ""} uploaded` : "Required: min 1 image"}</p>
              </div>
              {cnt > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Uploaded
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  <Clock className="h-3.5 w-3.5" /> Pending
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        {/* Upload Form */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <ImagePlus className="h-5 w-5 text-teal-600" /> Upload for Day {selectedDay}
            </CardTitle>
            <CardDescription>
              Sent directly to {team.mentor_name ? <b>{team.mentor_name}</b> : "your assigned mentor"} &amp; logged for TPO.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="daily-file">Project Photo *</Label>
                <Input id="daily-file" type="file" accept="image/*" onChange={handleFile} className="mt-1.5 cursor-pointer" />
              </div>
              {previewUrl && (
                <div className="overflow-hidden rounded-xl border bg-slate-50">
                  <img src={previewUrl} alt="Upload preview" className="max-h-56 w-full object-contain" />
                </div>
              )}
              <div>
                <Label htmlFor="daily-caption">Caption (optional)</Label>
                <Input
                  id="daily-caption"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="e.g. Working prototype & booth setup"
                  className="mt-1.5"
                />
              </div>
              <Button type="submit" variant="teal" className="w-full" loading={busy} disabled={!previewUrl}>
                <Upload /> Upload Day {selectedDay} Image
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Uploaded Images for Selected Day */}
        <Card>
          <CardHeader>
            <CardTitle>TechManjari Day {selectedDay} Uploads ({dayUploads.length})</CardTitle>
            <CardDescription>Click any image to view full size.</CardDescription>
          </CardHeader>
          <CardContent>
            {dayUploads.length === 0 ? (
              <EmptyState icon={Camera} title={`No uploads for Day ${selectedDay} yet`} description="Upload at least one project image for your mentor." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {dayUploads.map((u) => (
                  <div key={u.id} className="overflow-hidden rounded-xl border bg-white">
                    <button type="button" onClick={() => setLightbox(u)} className="block w-full bg-slate-100">
                      <img src={u.image_data} alt={u.caption ?? `Day ${u.day_number}`} className="h-44 w-full object-cover transition-transform hover:scale-[1.02]" />
                    </button>
                    <div className="flex items-start justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800">{u.caption || "No caption"}</p>
                        <p className="mt-0.5 text-xs text-slate-400">{fmtDate(u.created_at, "dd MMM yyyy, hh:mm a")}</p>
                      </div>
                      <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0 text-red-600 hover:bg-red-50" onClick={() => void handleDelete(u.id)} aria-label="Delete upload">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Day {lightbox?.day_number} Progress Photo</DialogTitle>
          </DialogHeader>
          {lightbox && (
            <div>
              <img src={lightbox.image_data} alt={lightbox.caption ?? "Progress"} className="max-h-[70vh] w-full rounded-lg object-contain bg-slate-950" />
              {lightbox.caption && <p className="mt-3 text-sm text-slate-700">{lightbox.caption}</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
