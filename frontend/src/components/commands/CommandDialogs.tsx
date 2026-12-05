import { useRef, useState } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { useRetained } from '../../hooks/usePresence'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { FormField } from '../ui/FormField'
import { TextInput } from '../ui/TextInput'
import { CONFIRM_COPY, type ConfirmableAction } from './presets'
import type { CommandRunner } from './useCommandRunner'

/**
 * The two dialogs the Commands tile puts in front of a destructive action.
 *
 * Shared between the compact grid, the console's panel and the library so a
 * kick issued from any of them reads the same and sends the same string.
 *
 * Each is rendered by its parent all the time and shown while `action` / `type`
 * is set; the last value is kept while the dialog fades out.
 */

interface ConfirmDialogProps {
  /** Null while closed; the fade-out still draws the last one. */
  action: ConfirmableAction | null
  /** Disables the confirm button while a power action is already in flight. */
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}

export function LifecycleConfirmDialog({
  action: requested,
  busy,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const action = useRetained(requested)
  const copy = CONFIRM_COPY[action ?? 'stop']
  return (
    <Dialog open={requested !== null} onClose={onCancel} title={copy.title} size="sm">
      <p className="text-text-secondary m-0">{copy.body}</p>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          variant="danger"
          onClick={onConfirm}
          // Force stop is deliberately never blocked by `busy`: the state it
          // exists to escape is a graceful stop that is still in flight.
          disabled={action !== 'force-stop' && busy}
        >
          {copy.button}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

interface KickBanDialogProps {
  /** Null while closed; the fade-out still draws the last one. */
  type: 'kick' | 'ban' | null
  onCancel: () => void
  /** Receives the assembled command, e.g. `kick Steve griefing`. */
  onSubmit: (command: string) => void
}

export function KickBanDialog({ type: requested, onCancel, onSubmit }: KickBanDialogProps) {
  const type = useRetained(requested)
  return (
    <Dialog
      open={requested !== null}
      onClose={onCancel}
      title={type === 'ban' ? 'Ban player' : 'Kick player'}
      size="sm"
    >
      <KickBanForm type={type === 'ban' ? 'ban' : 'kick'} onCancel={onCancel} onSubmit={onSubmit} />
    </Dialog>
  )
}

// Inside the dialog, so the two fields start empty each time it opens: the
// dialog unmounts its content once the fade-out ends.
function KickBanForm({
  type,
  onCancel,
  onSubmit,
}: Omit<KickBanDialogProps, 'type'> & {
  type: 'kick' | 'ban'
}) {
  const [playerName, setPlayerName] = useState('')
  const [reason, setReason] = useState('')
  const name = playerName.trim()
  const form = useRef<HTMLFormElement>(null)
  useDialogFocus(form, 'input', type)

  return (
    <form
      ref={form}
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (name) onSubmit(`${type} ${name}${reason.trim() ? ' ' + reason.trim() : ''}`)
      }}
    >
      <FormField label="Player name">
        <TextInput
          label="Player name"
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
        />
      </FormField>
      <FormField label="Reason">
        <TextInput label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="danger" disabled={!name}>
          {type === 'kick' ? 'Kick' : 'Ban'}
        </Button>
      </DialogActions>
    </form>
  )
}

/** Both dialogs for one runner: the library, the grid and the console panel render this. */
export function RunnerDialogs({ runner }: { runner: CommandRunner }) {
  const { lifecycle, modal, setModal, send } = runner
  return (
    <>
      <LifecycleConfirmDialog
        action={lifecycle.confirmAction}
        busy={lifecycle.busy !== null}
        onCancel={() => lifecycle.setConfirmAction(null)}
        onConfirm={lifecycle.runConfirmed}
      />
      <KickBanDialog
        type={modal}
        onCancel={() => setModal(null)}
        onSubmit={(cmd) => {
          send(cmd)
          setModal(null)
        }}
      />
    </>
  )
}

/** The wedged-stop escape hatch and the last power-action error, under a command list. */
export function RunnerStatus({ runner }: { runner: CommandRunner }) {
  const { lifecycle } = runner
  return (
    <>
      {(lifecycle.busy === 'stop' || lifecycle.busy === 'restart') && (
        <div className="flex shrink-0 items-center justify-between gap-2 text-xs">
          <span className="text-text-muted">
            {lifecycle.busy === 'stop' ? 'Stopping…' : 'Restarting…'}
          </span>
          <Button
            size="sm"
            variant="danger"
            onClick={() => lifecycle.setConfirmAction('force-stop')}
          >
            Force stop
          </Button>
        </div>
      )}
      {lifecycle.error && (
        <div role="alert" className="text-danger shrink-0 text-xs">
          Action failed: {lifecycle.error}
        </div>
      )}
    </>
  )
}
