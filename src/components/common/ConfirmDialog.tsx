import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/utils";
import { toast } from "sonner";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  variant?: "default" | "destructive" | "teal" | "navy";
  /** Ask for a note; `required` enforces at least 5 chars */
  note?: { label: string; placeholder?: string; required?: boolean };
  onConfirm: (note: string) => Promise<void> | void;
  successMessage?: string;
}

/** Controlled confirmation modal with optional reason field. */
export function ConfirmDialog({ options, onClose }: { options: ConfirmOptions | null; onClose: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setNote(""), [options]);

  const tooShort = options?.note?.required && note.trim().length < 5;

  const run = async () => {
    if (!options) return;
    setBusy(true);
    try {
      await options.onConfirm(note.trim());
      if (options.successMessage) toast.success(options.successMessage);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!options} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{options?.title}</DialogTitle>
          {options?.description && <DialogDescription>{options.description}</DialogDescription>}
        </DialogHeader>
        {options?.note && (
          <div className="space-y-1.5">
            <Label htmlFor="confirm-note">{options.note.label}{options.note.required && <span className="text-red-500"> *</span>}</Label>
            <Textarea id="confirm-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={options.note.placeholder} />
            {options.note.required && <p className="text-xs text-slate-400">Minimum 5 characters.</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={options?.variant ?? "default"} onClick={run} loading={busy} disabled={!!tooShort}>
            {options?.confirmLabel ?? "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
