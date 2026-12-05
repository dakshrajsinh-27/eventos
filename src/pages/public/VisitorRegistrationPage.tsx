import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Building2, CheckCircle2, Download, FileDown, GraduationCap, RefreshCw, Ticket, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/common/misc";
import { COLLEGE_NAME, DEFAULT_EDITION, EDITIONS, EVENT_NAME } from "@/lib/constants";
import { downloadEidPdf, downloadEidPng, preloadEidLogo, renderEidCardCanvas } from "@/lib/eidCard";
import { rpc } from "@/lib/supabase";
import { visitorSchema, type VisitorForm } from "@/lib/validation";
import { cn, errorMessage } from "@/lib/utils";
import type { Visitor } from "@/types/database";

export default function VisitorRegistrationPage() {
  const [registered, setRegistered] = useState<Visitor | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const form = useForm<VisitorForm>({
    resolver: zodResolver(visitorSchema),
    defaultValues: {
      edition_year: DEFAULT_EDITION,
      visitor_type: "EXPERT",
      expert_subtype: "TECHNICAL",
      full_name: "",
      organization: "",
      student_count: null,
      email: "",
      mobile: "",
    },
  });

  const { register, watch, setValue, handleSubmit, reset, formState: { errors, isSubmitting } } = form;
  const visitorType = watch("visitor_type");
  const expertSubtype = watch("expert_subtype");

  useEffect(() => {
    if (!registered) return;
    let active = true;
    const draw = (logoImg?: HTMLImageElement | null) => {
      if (!active || !previewCanvasRef.current) return;
      const src = renderEidCardCanvas(registered, logoImg);
      const dst = previewCanvasRef.current;
      dst.width = src.width;
      dst.height = src.height;
      dst.getContext("2d")?.drawImage(src, 0, 0);
    };
    draw(null);
    void preloadEidLogo().then((img) => {
      if (img) draw(img);
    });
    return () => {
      active = false;
    };
  }, [registered]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const visitor = await rpc<Visitor>("register_visitor", values);
      setRegistered(visitor);
      toast.success("Visitor pass generated!");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  if (registered) {
    return (
      <div className="container max-w-3xl py-12">
        <div className="text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-3xl font-extrabold text-navy">Your {EVENT_NAME} e-ID Card is Ready!</h1>
          <p className="mt-1 text-slate-600">
            Visitor ID <span className="font-mono font-bold text-navy">{registered.visitor_code}</span> · Show this QR pass at the event gate.
          </p>
        </div>

        <Card className="mt-8 overflow-hidden bg-[#E9E8EF]/40 p-4 sm:p-8">
          <canvas ref={previewCanvasRef} className="mx-auto block w-full max-w-[380px] sm:max-w-[430px] rounded-2xl shadow-lift" />
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button size="lg" onClick={() => void downloadEidPng(registered)}>
              <Download /> Download PNG e-ID
            </Button>
            <Button size="lg" variant="orange" onClick={() => void downloadEidPdf(registered)}>
              <FileDown /> Download PDF e-ID
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                setRegistered(null);
                reset({ edition_year: DEFAULT_EDITION, visitor_type: "EXPERT", expert_subtype: "TECHNICAL", full_name: "", organization: "", student_count: null, email: "", mobile: "" });
              }}
            >
              <RefreshCw /> Register Another Visitor
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="container max-w-3xl py-12">
      <div className="text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
          <Ticket className="h-3.5 w-3.5" /> {EVENT_NAME} · Instant QR e-ID Pass
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">Visitor Registration</h1>
        <p className="mt-2 text-slate-500">
          No login required. Register for {COLLEGE_NAME}&apos;s {EVENT_NAME} showcase and download your e-ID card instantly.
        </p>
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Choose Visitor Category</CardTitle>
          <CardDescription>Expert visitors receive an Expert Pass; general attendees receive a standard Visitor Pass.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-6" noValidate>
            {/* Visitor Type */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  setValue("visitor_type", "EXPERT");
                  if (!expertSubtype) setValue("expert_subtype", "TECHNICAL");
                }}
                className={cn(
                  "flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all",
                  visitorType === "EXPERT" ? "border-navy bg-navy/5" : "border-slate-200 hover:border-slate-300",
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-bold text-navy">Expert Visitor</p>
                  <p className="text-xs text-slate-500">Industry / Technical Experts &amp; School Educators bringing student groups.</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setValue("visitor_type", "GENERAL");
                  setValue("expert_subtype", null);
                }}
                className={cn(
                  "flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all",
                  visitorType === "GENERAL" ? "border-teal bg-teal-50/70" : "border-slate-200 hover:border-slate-300",
                )}
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                  <User className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-bold text-navy">General Visitor</p>
                  <p className="text-xs text-slate-500">Quick registration with just your name and mobile number.</p>
                </div>
              </button>
            </div>

            {visitorType === "EXPERT" && (
              <div className="rounded-xl border bg-slate-50/70 p-4 space-y-4">
                <Label>Expert Sub-Type *</Label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setValue("expert_subtype", "TECHNICAL")}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border bg-white px-4 py-3 text-left text-sm font-semibold transition-all",
                      expertSubtype === "TECHNICAL" ? "border-royal text-royal ring-2 ring-royal/20" : "border-slate-200 text-slate-700",
                    )}
                  >
                    <Building2 className="h-4 w-4" /> Technical Expert (Industry / Office)
                  </button>
                  <button
                    type="button"
                    onClick={() => setValue("expert_subtype", "SCHOOL")}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border bg-white px-4 py-3 text-left text-sm font-semibold transition-all",
                      expertSubtype === "SCHOOL" ? "border-royal text-royal ring-2 ring-royal/20" : "border-slate-200 text-slate-700",
                    )}
                  >
                    <GraduationCap className="h-4 w-4" /> School Expert (With Students)
                  </button>
                </div>
                <FieldError message={errors.expert_subtype?.message} />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="vis-edition">Event Edition *</Label>
                <Select id="vis-edition" {...register("edition_year")} className="mt-1.5">
                  {EDITIONS.map((yr) => <option key={yr} value={yr}>{EVENT_NAME} {yr}</option>)}
                </Select>
              </div>
              <div>
                <Label htmlFor="vis-name">Full Name *</Label>
                <Input id="vis-name" {...register("full_name")} placeholder="e.g. Arvind Patel" className="mt-1.5" />
                <FieldError message={errors.full_name?.message} />
              </div>
              <div>
                <Label htmlFor="vis-mobile">Mobile Number *</Label>
                <Input id="vis-mobile" {...register("mobile")} placeholder="e.g. 9825012345" className="mt-1.5" />
                <FieldError message={errors.mobile?.message} />
              </div>

              {visitorType === "EXPERT" && (
                <>
                  <div>
                    <Label htmlFor="vis-email">Email Address *</Label>
                    <Input id="vis-email" type="email" {...register("email")} placeholder="name@organization.com" className="mt-1.5" />
                    <FieldError message={errors.email?.message} />
                  </div>
                  <div className={expertSubtype === "SCHOOL" ? "" : "sm:col-span-2"}>
                    <Label htmlFor="vis-org">
                      {expertSubtype === "SCHOOL" ? "School Name *" : "Office or Company Name *"}
                    </Label>
                    <Input
                      id="vis-org"
                      {...register("organization")}
                      placeholder={expertSubtype === "SCHOOL" ? "e.g. Shree Swaminarayan Gurukul" : "e.g. eInfochips / TCS"}
                      className="mt-1.5"
                    />
                    <FieldError message={errors.organization?.message} />
                  </div>
                  {expertSubtype === "SCHOOL" && (
                    <div>
                      <Label htmlFor="vis-students">Total Students Coming *</Label>
                      <Input id="vis-students" type="number" min={1} max={500} {...register("student_count")} placeholder="e.g. 30" className="mt-1.5" />
                      <FieldError message={errors.student_count?.message} />
                    </div>
                  )}
                </>
              )}
            </div>

            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
              <Ticket /> Generate Visitor e-ID Card
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
