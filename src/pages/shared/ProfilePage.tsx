import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { KeyRound, Save } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, InfoRow, PageHeader } from "@/components/common/misc";
import { ROLE_LABEL, useAuth } from "@/contexts/AuthContext";
import { rpc, supabase } from "@/lib/supabase";
import { passwordSchema, PHONE_RE } from "@/lib/validation";
import { errorMessage, fmtDate } from "@/lib/utils";

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "Name is required").max(120),
  phone: z.string().trim().refine((v) => v === "" || PHONE_RE.test(v), "Enter a valid phone number"),
});

export default function ProfilePage({ base, extra }: { base: string; extra?: ReactNode }) {
  const { profile, refreshProfile } = useAuth();
  const form = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    values: { full_name: profile?.full_name ?? "", phone: profile?.phone ?? "" },
  });
  const pw = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema) });
  const [savingPw, setSavingPw] = useState(false);

  const save = form.handleSubmit(async (v) => {
    try {
      await rpc("update_my_profile", { p_full_name: v.full_name, p_phone: v.phone });
      await refreshProfile();
      toast.success("Profile updated");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  const changePassword = pw.handleSubmit(async ({ password }) => {
    setSavingPw(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPw(false);
    if (error) return toast.error(error.message);
    pw.reset({ password: "", confirm: "" });
    toast.success("Password changed");
  });

  if (!profile) return null;

  return (
    <div className="max-w-4xl">
      <PageHeader title="My Profile" crumbs={[{ label: "Dashboard", to: base }, { label: "Profile" }]} />
      <Card className="mb-6 flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center">
        <Avatar name={profile.full_name} className="h-16 w-16 text-lg" />
        <div className="flex-1">
          <p className="text-xl font-bold text-navy">{profile.full_name}</p>
          <p className="text-sm text-slate-500">{profile.email}</p>
        </div>
        <dl className="grid grid-cols-2 gap-6">
          <InfoRow label="Role" value={ROLE_LABEL[profile.role]} />
          <InfoRow label="Member since" value={fmtDate(profile.created_at)} />
        </dl>
      </Card>
      {extra}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Personal details</CardTitle><CardDescription>Your email is your login and can't be changed here.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={save} className="space-y-4" noValidate>
              <div><Label htmlFor="full_name">Full name</Label><Input id="full_name" {...form.register("full_name")} className="mt-1.5" /><FieldError message={form.formState.errors.full_name?.message} /></div>
              <div><Label htmlFor="email">Email</Label><Input id="email" value={profile.email} disabled className="mt-1.5" /></div>
              <div><Label htmlFor="phone">Phone</Label><Input id="phone" {...form.register("phone")} className="mt-1.5" /><FieldError message={form.formState.errors.phone?.message} /></div>
              <Button type="submit" loading={form.formState.isSubmitting}><Save /> Save changes</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Change password</CardTitle><CardDescription>At least 8 characters with upper, lower case and a number.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="space-y-4" noValidate>
              <div><Label htmlFor="np">New password</Label><Input id="np" type="password" autoComplete="new-password" {...pw.register("password")} className="mt-1.5" /><FieldError message={pw.formState.errors.password?.message} /></div>
              <div><Label htmlFor="cp">Confirm password</Label><Input id="cp" type="password" autoComplete="new-password" {...pw.register("confirm")} className="mt-1.5" /><FieldError message={pw.formState.errors.confirm?.message} /></div>
              <Button type="submit" variant="navy" loading={savingPw}><KeyRound /> Update password</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
