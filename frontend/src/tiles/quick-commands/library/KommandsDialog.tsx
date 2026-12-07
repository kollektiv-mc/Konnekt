import { Button } from '../../../components/ui/Button'
import { Dialog, DialogActions } from '../../../components/ui/Dialog'
import { FadeText } from '../../../components/ui/FadeText'
import { Field, Fields } from '../../../components/ui/Inspector'
import { useCommandsStore } from '../../../stores/useCommandsStore'
import type {
  CommandButton,
  KommandsSavedCommand,
  KommandsStatus,
} from '../../../stores/useCommandsStore'

interface KommandsDialogProps {
  open: boolean
  onClose: () => void
  status: KommandsStatus | null
  saved: KommandsSavedCommand[]
  items: CommandButton[]
  onAdd: (saved: KommandsSavedCommand) => void
}

const NOTE = 'text-text-muted m-0'

/**
 * What the other application has linked, and an Add on each one that is not a
 * button here yet.
 *
 * Kommands (kollektiv-mc/Kommands) owns the canonical copy and Konnekt only
 * ever reads it. That asymmetry is the whole design: with one writer there is
 * nothing to merge and no way for the two to disagree. Linking there makes a
 * command visible here and nothing more; adding it is the decision taken on
 * this side, and the button it makes then follows its original.
 *
 * Not having Kommands is the common state, and it is written as a plain fact
 * rather than as an error.
 */
export function KommandsDialog({
  open,
  onClose,
  status,
  saved,
  items,
  onAdd,
}: KommandsDialogProps) {
  const refreshKommands = useCommandsStore((s) => s.refreshKommands)
  const added = new Set(items.map((it) => it.link?.id).filter(Boolean))
  const listed = status?.installed && !status.unsupported && !status.error

  return (
    <Dialog open={open} onClose={onClose} title="From Kommands">
      {!status?.installed ? (
        <>
          <p className={NOTE}>
            Nothing linked yet. Link a saved command in Kommands to see it here.
          </p>
          {status && status.brokenCount > 0 && (
            <p className="text-warning m-0">
              The file Kommands shares is gone. The commands that followed it are marked in the list
              and still run their last text.
            </p>
          )}
        </>
      ) : status.unsupported ? (
        <p className="text-warning m-0">
          Kommands wrote a newer format (version {status.version || 'unknown'}) than this build
          understands. Update Konnekt to use linked commands.
        </p>
      ) : status.error ? (
        <p className="text-danger m-0">{status.error}</p>
      ) : saved.length === 0 ? (
        <p className={NOTE}>Nothing linked yet. Link a saved command in Kommands to see it here.</p>
      ) : (
        <div className="flex flex-col">
          {saved.map((sc) => {
            const has = added.has(sc.id)
            return (
              <div key={sc.id} className="flex items-center gap-3 py-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <FadeText>{sc.label}</FadeText>
                  <FadeText className="text-text-muted text-1xs font-mono">{sc.command}</FadeText>
                </div>
                <Button
                  variant="quiet"
                  onClick={() => onAdd(sc)}
                  disabled={has}
                  aria-label={has ? `${sc.label} is added` : `Add ${sc.label}`}
                >
                  {has ? 'Added' : 'Add'}
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {listed || status?.installed ? (
        <Fields>
          {listed && <Field label="Linked">{status.savedCount}</Field>}
          {status?.path && (
            <Field label="File" copy={status.path}>
              {status.path}
            </Field>
          )}
          {status && status.rejected > 0 && (
            <Field label="Skipped">{status.rejected} malformed</Field>
          )}
        </Fields>
      ) : null}

      <DialogActions>
        <Button onClick={() => void refreshKommands().catch(console.error)}>Refresh</Button>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  )
}
