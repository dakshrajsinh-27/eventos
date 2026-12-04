import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Info, MailPlus, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, LoadingScreen, PageHeader } from "@/components/common/misc";
import { useAuth } from "@/contexts/AuthContext";
import { DEPARTMENTS } from "@/lib/constants";
import { callFunction, isSupabaseConfigured, supabase } from "@/lib/supabase";
import { mentorSchema, type MentorForm } from "@/lib/validation";
import { unwrap, useQuery } from "@/hooks/useQuery";
import { errorMessage } from "@/lib/utils";
import type { MentorProfile } from "@/types/database";

const FIELDS: { name: keyof MentorForm; label: string; placeholder: string; type?: string; list?: string }[] = [
  { name: "full_name", label: "Full Name", placeholder: "Dr. Kavita Mehta" },
  { name: "official_email", label: "Official Email", placeholder: "kavita.mehta@college.edu", type: "email" },
  { name: "employee_id", label: "Employee ID", placeholder: "EMP1024" },
  { name: "department", label: "Department", placeholder: "Computer Engineering", list: "mentor-depts" },
  { name: "designation", label: "Designation", placeholder: "Associate Professor", list: "mentor-desig" },
  { name: "contact_number", label: "Contact Number", placeholder: "+91 98765 43210", type: "tel" },
  { name: "specialization", label: "Specialization", placeholder: "Machine Learning, IoT" },
];

export default function MentorFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { profile } = useAuth();
  const existing = useQuery(async () => (id ? (unwrap(await supabase.from("mentor_profiles").select("*").eq("id", id).maybeSingle()) as MentorProfile | null) : null), [id]);
  const [sendInviteAfter, setSendInviteAfter] = useState(false);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<MentorForm>({ resolver: zodResolver(mentorSchema) });
  useEffect(() => { if (existing.data) reset(existing.data); }, [existing.data, reset]);

  const submitForm = (invite: boolean) => {
    setSendInviteAfter(invite);
    return handleSubmit(async (v) => {
      const res = editing
        ? await supabase.from("mentor_profiles").update({ full_name: v.full_name, employee_id: v.employee_id, department: v.department, designation: v.designation, contact_number: v.contact_number, specialization: v.specialization }).eq("id", id!)
        : await supabase.from("mentor_profiles").insert({ ...v, official_email: v.official_email.toLowerCase(), created_by: profile!.id }).select("*").maybeSingle();
      if (res.error) {
        const msg = res.error.code === "23505" ? (res.error.message.includes("employee") ? "Employee ID already exists" : "A mentor with this email already exists") : res.error.message;
        return toast.error(msg);
      }
      if (!editing && invite && res.data) {
        try {
          const created = res.data as MentorProfile;
          const inv = await callFunction<{ email_sent?: boolean; email_error?: string }>("mentor-admin", { action: "resend_invite", mentor_id: created.id });
          if (isSupabaseConfigured || inv.email_sent) {
            toast.success(`Mentor added and invitation email sent to ${created.official_email}`);
          } else {
            toast.warning(`Mentor saved for ${created.official_email}, but email was not sent: ${inv.email_error || "Configure SMTP_USER/SMTP_PASS in your server environment variables"}`);
          }
        } catch (e) {
          toast.error(`Mentor saved, but invite failed: ${errorMessage(e)}`);
        }
      } else {
        toast.success(editing ? "Mentor updated" : "Mentor added. Use 'Send invite' or assign them to a team to send their login email.");
      }
      navigate("/tpo/mentors");
    })();
  };

  if (existing.loading) return <LoadingScreen />;
  return (
    <div className="max-w-3xl">
      <PageHeader title={editing ? "Edit Mentor" : "Add Mentor"} crumbs={[{ label: "Dashboard", to: "/tpo" }, { label: "Mentors", to: "/tpo/mentors" }, { label: editing ? "Edit" : "Add" }]} />
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={(e) => { e.preventDefault(); void submitForm(!editing); }} noValidate className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <div key={f.name} className={f.name === "specialization" ? "sm:col-span-2" : ""}>
                  <Label htmlFor={f.name}>{f.label} *</Label>
                  <Input id={f.name} type={f.type} list={f.list} {...register(f.name)} disabled={editing && f.name === "official_email"} aria-invalid={!!errors[f.name]} placeholder={f.placeholder} className="mt-1.5" />
                  <FieldError message={errors[f.name]?.message} />
                </div>
              ))}
            </div>
            <datalist id="mentor-depts">{DEPARTMENTS.map((d) => <option key={d} value={d} />)}</datalist>
            <datalist id="mentor-desig">{["Professor", "Associate Professor", "Assistant Professor", "Head of Department", "Lecturer", "Industry Mentor"].map((d) => <option key={d} value={d} />)}</datalist>
            <p className="flex gap-2 rounded-lg bg-royal-50 p-3 text-sm text-royal-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              {editing ? "The official email is tied to the mentor's login and cannot be changed." : "No password is created here. Click 'Add & send invite' (or assign them to a team later) to create their account and email their login details."}
            </p>
            <div className="flex flex-wrap justify-end gap-2 border-t pt-5">
              <Button type="button" variant="outline" onClick={() => navigate("/tpo/mentors")}>Cancel</Button>
              {!editing && (
                <Button type="button" variant="outline" loading={isSubmitting && !sendInviteAfter} onClick={() => void submitForm(false)}>
                  <Save /> Add mentor only
                </Button>
              )}
              <Button type="submit" loading={isSubmitting && (editing || sendInviteAfter)}>
                {editing ? <><Save /> Save changes</> : <><MailPlus /> Add &amp; send invite</>}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
