import { Button } from './ui/Button'
import { Dialog, DialogActions } from './ui/Dialog'

interface Props {
  open: boolean
  saving: boolean
  onCancel: () => void
  /** Left out where throwing the changes away is not one of the choices (run). */
  onDiscard?: () => void
  onSaveAndContinue: () => void
  /** What holds the changes, or what the save is for. */
  body?: string
  confirmLabel?: string
}

const DEFAULT_BODY = 'You have unsaved changes. Save them first, or discard them?'

// Shown before anything replaces what an editor holds while it has unsaved
// changes. The scheduler editor (#124) and the config editor ask through it.
// What happens after the choice is the caller's, carried by
// hooks/useDirtyGuard.ts, so the wording stays neutral about which action
// asked. A caller whose save is the only way on (the scheduler's run) leaves
// out `onDiscard` and passes its own wording. z-dialog, inside the maximize
// overlay's own stacking context, so the value orders it against the editor,
// not against the app (lib/layers.ts).
// Stays mounted through its fade (Dialog), so the caller passes `open` rather
// than mounting it conditionally.
export function UnsavedChangesDialog({
  open,
  saving,
  onCancel,
  onDiscard,
  onSaveAndContinue,
  body = DEFAULT_BODY,
  confirmLabel = 'Save & continue',
}: Props) {
  return (
    <Dialog open={open} onClose={onCancel} title="Unsaved changes" layer="z-dialog" size="sm">
      <p className="text-text-secondary m-0">{body}</p>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        {onDiscard && (
          <Button variant="danger" onClick={onDiscard}>
            Discard
          </Button>
        )}
        <Button variant="accent" onClick={onSaveAndContinue} disabled={saving}>
          {saving ? 'Saving…' : confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
