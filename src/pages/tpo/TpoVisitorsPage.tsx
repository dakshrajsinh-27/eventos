import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Building2, Camera, CheckCircle2, Download, FileDown, GraduationCap, QrCode, Ticket, User, UserCheck, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState, PageHeader, Pagination, SearchInput, StatCard, StatusBadge, TableSkeleton } from "@/components/common/misc";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { useEdition } from "@/contexts/EditionContext";
import { downloadEidPdf, downloadEidPng, exportCsv } from "@/lib/eidCard";
import { rpc } from "@/lib/supabase";
import { useQuery } from "@/hooks/useQuery";
import { errorMessage, fmtDate } from "@/lib/utils";
import type { Visitor } from "@/types/database";

interface VisitorsQueryPayload {
  rows: Visitor[];
  total: number;
  page: number;
  pages: number;
  stats: {
    total: number;
    tech_count: number;
    school_count: number;
    school_students: number;
    general_count: number;
    total_with_students?: number;
    checked_in_count?: number;
  };
}

export default function TpoVisitorsPage() {
  const { edition } = useEdition();
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  // Gate Scanner / Check-In modal state
  const [scanOpen, setScanOpen] = useState(false);
  const [scanCode, setScanCode] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [checkedVisitor, setCheckedVisitor] = useState<Visitor | null>(null);
  const [camActive, setCamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const q = useQuery(
    () =>
      rpc<VisitorsQueryPayload>("tpo_visitors_query", {
        p_edition: edition,
        p_page: page,
        p_page_size: 25,
        p_type: typeFilter,
        p_search: search,
      }),
    [edition, page, typeFilter, search],
  );

  const rows = q.data?.rows ?? [];
  const total = q.data?.total ?? 0;
  const pages = q.data?.pages ?? 1;
  const stats = q.data?.stats;

  // Optional live camera QR detection (Chrome / Android / Edge BarcodeDetector)
  useEffect(() => {
    if (!scanOpen || !camActive) return;
    let stream: MediaStream | null = null;
    let timer: number | null = null;
    let stopped = false;

    const startCamera = async () => {
      try {
        const Detector = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
        if (!Detector) {
          toast.info("Live camera QR scan works best on Chrome/Android. You can type or scan with a USB scanner below.");
          setCamActive(false);
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new Detector({ formats: ["qr_code"] });
        timer = window.setInterval(async () => {
          if (!videoRef.current || stopped) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue;
            if (raw) {
              setCamActive(false);
              setScanCode(raw);
              void handleGateCheckIn(raw);
            }
          } catch {
            /* ignore frame decode errors */
          }
        }, 450);
      } catch (err) {
        toast.error(errorMessage(err));
        setCamActive(false);
      }
    };

    void startCamera();
    return () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scanOpen, camActive]);

  const handleGateCheckIn = async (rawInput?: string) => {
    const codeToUse = (rawInput ?? scanCode).trim();
    if (!codeToUse) return toast.error("Scan a QR code or enter a Pass ID");
    setScanBusy(true);
    try {
      const updated = await rpc<Visitor>("tpo_checkin_visitor", { p_code: codeToUse });
      setCheckedVisitor(updated);
      setScanCode("");
      toast.success(`Checked in: ${updated.full_name} (${updated.visitor_code})`);
      await q.reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setScanBusy(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const allRows: Visitor[] = [];
      const chunkSize = 2000;
      for (let offset = 0; ; offset += chunkSize) {
        const chunk = await rpc<Visitor[]>("tpo_visitors_export_chunk", {
          p_edition: edition,
          p_offset: offset,
          p_limit: chunkSize,
          p_type: typeFilter,
          p_search: search,
        });
        allRows.push(...chunk);
        if (chunk.length < chunkSize) break;
      }

      exportCsv(
        `techmanjari-${edition}-visitors.csv`,
        ["Visitor ID", "Edition", "Type", "Sub-Type", "Name", "Organization / School", "Students", "Email", "Mobile", "Gate Check-Ins", "Registered"],
        allRows.map((v) => [
          v.visitor_code,
          v.edition_year,
          v.visitor_type,
          v.expert_subtype ?? "",
          v.full_name,
          v.organization ?? "",
          v.student_count ?? "",
          v.email ?? "",
          v.mobile,
          v.check_in_count ?? 0,
          fmtDate(v.created_at),
        ]),
      );
      toast.success(`Exported ${allRows.length} visitor record(s)`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Visitor Registry & Gate Check-In"
        description={`TechManjari ${edition} · View, search, verify QR passes at the entry gate and export visitor records.`}
        crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Visitors" }]}
        actions={
          <>
            <Button variant="orange" onClick={() => { setCheckedVisitor(null); setScanOpen(true); }}>
              <QrCode /> Gate Check-In / Scanner
            </Button>
            <Button variant="outline" loading={exporting} onClick={() => void handleExport()} disabled={total === 0}>
              <Download /> Export CSV ({total})
            </Button>
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Visitors (incl. Students)"
          value={stats?.total_with_students ?? stats?.total}
          hint={`${stats?.total ?? 0} passes · ${stats?.school_students ?? 0} students · ${stats?.checked_in_count ?? 0} checked in`}
          icon={Ticket}
          tone="royal"
          loading={q.loading && !q.data}
        />
        <StatCard label="Technical Experts" value={stats?.tech_count} icon={Building2} tone="violet" loading={q.loading && !q.data} />
        <StatCard label="School Experts" value={stats?.school_count} hint={`${stats?.school_students ?? 0} accompanying students`} icon={GraduationCap} tone="amber" loading={q.loading && !q.data} />
        <StatCard label="General Visitors" value={stats?.general_count} icon={Users} tone="teal" loading={q.loading && !q.data} />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Visitor ID, name, org, mobile…" />
          <Select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }} className="sm:w-56" aria-label="Filter by visitor type">
            <option value="all">All Visitor Types</option>
            <option value="EXPERT_TECH">Technical Experts</option>
            <option value="EXPERT_SCHOOL">School Experts</option>
            <option value="GENERAL">General Visitors</option>
          </Select>
        </div>

        {q.loading && !q.data ? <TableSkeleton cols={8} /> : q.error ? <div className="p-5"><ErrorState message={q.error} onRetry={q.reload} /></div> : total === 0 ? (
          <div className="p-5"><EmptyState icon={User} title="No visitors found" description="Visitors can register on /visitor-register without logging in." /></div>
        ) : (
          <>
            <Table>
              <THead>
                <TR>
                  <TH>Visitor ID</TH>
                  <TH>Name</TH>
                  <TH>Badge</TH>
                  <TH>Organization / School</TH>
                  <TH>Students</TH>
                  <TH>Contact</TH>
                  <TH>Gate Status</TH>
                  <TH className="text-right">Actions</TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((v) => (
                  <TR key={v.id}>
                    <TD className="font-mono text-xs font-bold text-navy">{v.visitor_code}</TD>
                    <TD className="font-semibold text-slate-900">{v.full_name}</TD>
                    <TD>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={v.visitor_type} />
                        {v.expert_subtype && <span className="text-[11px] text-slate-500">{v.expert_subtype}</span>}
                      </div>
                    </TD>
                    <TD>{v.organization || "—"}</TD>
                    <TD>{v.student_count ?? "—"}</TD>
                    <TD>
                      <p>{v.mobile}</p>
                      {v.email && <p className="text-xs text-slate-500">{v.email}</p>}
                    </TD>
                    <TD>
                      {v.checked_in_at ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Checked in ({v.check_in_count ?? 1}×)
                        </span>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => void handleGateCheckIn(v.visitor_code)}>
                          <UserCheck /> Check In
                        </Button>
                      )}
                    </TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => void downloadEidPng(v)}><Download /> PNG</Button>
                        <Button size="sm" variant="outline" onClick={() => void downloadEidPdf(v)}><FileDown /> PDF</Button>
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pagination page={page} pages={pages} total={total} onPage={setPage} />
          </>
        )}
      </Card>

      {/* Gate Check-In & QR Scanner Dialog */}
      <Dialog open={scanOpen} onOpenChange={(o) => { setScanOpen(o); if (!o) setCamActive(false); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#F47735]" /> Gate Pass Check-In &amp; QR Verification
            </DialogTitle>
            <DialogDescription>
              Scan the visitor&apos;s QR code (phone camera or USB scanner) or enter their Pass ID (e.g. TM27-VIS-1007).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {camActive ? (
              <div className="overflow-hidden rounded-xl border bg-black">
                <video ref={videoRef} className="aspect-video w-full object-cover" muted playsInline />
                <div className="flex items-center justify-between bg-slate-900 px-3 py-2 text-xs text-white">
                  <span>Point camera at the QR code on the e-ID pass…</span>
                  <Button size="sm" variant="outline" onClick={() => setCamActive(false)}>Stop Camera</Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="outline" className="w-full" onClick={() => setCamActive(true)}>
                <Camera /> Start Camera QR Scanner
              </Button>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleGateCheckIn();
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <Input
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                placeholder="Scan or type Pass ID (e.g. TM27-VIS-1007)…"
                className="font-mono"
                autoFocus
              />
              <Button type="submit" variant="orange" loading={scanBusy}>
                <UserCheck /> Check In
              </Button>
            </form>

            {checkedVisitor && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" /> Verified &amp; Checked In
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-900">{checkedVisitor.visitor_code}</span>
                </div>
                <p className="mt-1 text-base font-bold text-[#172B65]">{checkedVisitor.full_name}</p>
                <p className="text-xs text-slate-600">
                  {checkedVisitor.visitor_type}
                  {checkedVisitor.organization ? ` · ${checkedVisitor.organization}` : ""}
                  {checkedVisitor.student_count ? ` · ${checkedVisitor.student_count} students` : ""}
                  {` · Gate Entries: ${checkedVisitor.check_in_count ?? 1}`}
                </p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
