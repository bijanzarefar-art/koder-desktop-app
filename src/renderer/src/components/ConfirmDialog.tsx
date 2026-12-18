import { Button } from '@renderer/components/ui/button';
import { Dialog, DialogContent } from '@renderer/components/ui/primitives';

/** A yes/no question before something is removed. Closing it by any other way means no. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent title={title}>
        <p dir="auto" className="mb-4 text-sm text-muted-foreground text-start">{body}</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" data-testid="confirm-cancel-btn" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button type="button" variant="destructive" data-testid="confirm-ok-btn" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
