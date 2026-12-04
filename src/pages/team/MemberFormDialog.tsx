import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StudentFields } from "@/components/common/StudentFields";
import { rpc } from "@/lib/supabase";
import { emptyStudent, studentSchema, type StudentForm } from "@/lib/validation";
import { errorMessage } from "@/lib/utils";

export type MemberDialogState = { mode: "add"; initial?: Partial<StudentForm> } | { mode: "edit"; studentId: string; isLeader: boolean; initial: StudentForm } | null;

export function MemberFormDialog({ state, onClose, onDone }: { state: MemberDialogState; onClose: () => void; onDone: () => void }) {
  const { register, handleSubmit, reset, getValues, formState: { errors, isSubmitting } } = useForm<StudentForm>({ resolver: zodResolver(studentSchema) });
  useEffect(() => { if (state) reset({ ...emptyStudent, ...state.initial }); }, [state, reset]);

  const onSubmit = handleSubmit(async (v) => {
    try {
      if (state?.mode === "edit") await rpc("leader_update_member", { p_student: state.studentId, p: v });
      else await rpc("leader_add_member", { p: v });
      toast.success(state?.mode === "edit" ? "Member updated" : "Member added");
      onDone();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  });

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && !isSubmitting && onClose()}>
      <DialogContent wide>
        <DialogHeader>
          <DialogTitle>{state?.mode === "edit" ? "Edit member details" : "Add team member"}</DialogTitle>
          <DialogDescription>All eight fields are required. Enrollment numbers and emails must be unique across all teams.</DialogDescription>
        </DialogHeader>
        <form id="member-form" onSubmit={onSubmit} noValidate>
          <StudentFields register={register} errors={errors} prefix="" idPrefix="member" getValues={getValues} lockEmail={state?.mode === "edit" && state.isLeader} />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" form="member-form" loading={isSubmitting}>{state?.mode === "edit" ? "Save changes" : "Add member"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
