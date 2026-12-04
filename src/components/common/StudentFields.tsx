/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import type { FieldErrors, UseFormGetValues, UseFormRegister } from "react-hook-form";
import { Input, Select } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/common/misc";
import { DEPARTMENTS } from "@/lib/constants";
import { rpc } from "@/lib/supabase";
import { ENROLLMENT_RE } from "@/lib/validation";

function get(obj: any, path: string) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
}

/**
 * The eight student fields shared by the team leader, every member,
 * additional-member requests and member edits.
 */
export function StudentFields({ register, errors, prefix, getValues, lockEmail, idPrefix }: {
  register: UseFormRegister<any>;
  errors: FieldErrors<any>;
  prefix: string; // e.g. "leader" or "members.2" or "" for a flat form
  getValues?: UseFormGetValues<any>;
  lockEmail?: boolean;
  idPrefix?: string;
}) {
  const p = (f: string) => (prefix ? `${prefix}.${f}` : f);
  const err = (f: string) => (get(errors, p(f))?.message as string | undefined);
  const id = (f: string) => `${idPrefix ?? prefix ?? "s"}-${f}`.replace(/\./g, "-");
  const [enrState, setEnrState] = useState<"idle" | "checking" | "ok" | "taken" | "invalid">("idle");

  const checkEnrollment = async () => {
    const value = String(getValues?.(p("enrollment_number")) ?? "").trim();
    if (!ENROLLMENT_RE.test(value)) return setEnrState("invalid");
    setEnrState("checking");
    try {
      const ok = await rpc<boolean>("check_enrollment_available", { p_enrollment: value });
      setEnrState(ok ? "ok" : "taken");
    } catch {
      setEnrState("idle");
    }
  };

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <Label htmlFor={id("full_name")}>Full Name *</Label>
        <Input id={id("full_name")} {...register(p("full_name"))} aria-invalid={!!err("full_name")} placeholder="e.g. Aarav Shah" className="mt-1.5" />
        <FieldError message={err("full_name")} />
      </div>
      <div>
        <Label htmlFor={id("email")}>Email Address *</Label>
        <Input id={id("email")} type="email" {...register(p("email"))} readOnly={lockEmail} aria-invalid={!!err("email")} placeholder="name@college.edu" className="mt-1.5" />
        <FieldError message={err("email")} />
      </div>
      <div>
        <Label htmlFor={id("contact_number")}>Contact Number *</Label>
        <Input id={id("contact_number")} type="tel" {...register(p("contact_number"))} aria-invalid={!!err("contact_number")} placeholder="+91 98765 43210" className="mt-1.5" />
        <FieldError message={err("contact_number")} />
      </div>
      <div>
        <Label htmlFor={id("enrollment_number")}>Enrollment Number *</Label>
        <div className="mt-1.5 flex gap-2">
          <Input
            id={id("enrollment_number")}
            {...register(p("enrollment_number"), { onChange: () => setEnrState("idle") })}
            aria-invalid={!!err("enrollment_number") || enrState === "taken"}
            placeholder="e.g. 220123107045"
            className="uppercase"
          />
          {getValues && (
            <Button type="button" variant="outline" onClick={checkEnrollment} loading={enrState === "checking"} className="shrink-0">Validate</Button>
          )}
        </div>
        <FieldError message={err("enrollment_number")} />
        {enrState === "ok" && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Available</p>}
        {enrState === "taken" && <p className="mt-1 flex items-center gap-1 text-xs font-medium text-red-600"><XCircle className="h-3.5 w-3.5" /> Already registered in another team</p>}
        {enrState === "invalid" && <p className="mt-1 text-xs font-medium text-red-600">Use 6–20 letters or digits</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor={id("class_name")}>Class *</Label>
          <Input id={id("class_name")} {...register(p("class_name"))} aria-invalid={!!err("class_name")} placeholder="TY-A" className="mt-1.5" />
          <FieldError message={err("class_name")} />
        </div>
        <div>
          <Label htmlFor={id("semester")}>Semester *</Label>
          <Select id={id("semester")} {...register(p("semester"))} aria-invalid={!!err("semester")} className="mt-1.5">
            <option value="">Select</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((s) => <option key={s} value={s}>Sem {s}</option>)}
          </Select>
          <FieldError message={err("semester")} />
        </div>
      </div>
      <div>
        <Label htmlFor={id("branch")}>Branch *</Label>
        <Input id={id("branch")} {...register(p("branch"))} aria-invalid={!!err("branch")} placeholder="e.g. Computer Engineering" className="mt-1.5" list="branch-options" />
        <FieldError message={err("branch")} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={id("department")}>Department *</Label>
        <Input id={id("department")} {...register(p("department"))} aria-invalid={!!err("department")} placeholder="e.g. Faculty of Engineering" className="mt-1.5" list="department-options" />
        <FieldError message={err("department")} />
      </div>
      <datalist id="branch-options">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
      <datalist id="department-options">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
    </div>
  );
}
