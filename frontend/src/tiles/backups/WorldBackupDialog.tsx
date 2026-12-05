import { useEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Combobox } from '../../components/ui/Combobox'
import { Dialog, DialogActions } from '../../components/ui/Dialog'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import type { ServerWorld } from './useServerWorldNames'

interface Props {
  open: boolean
  worlds: ServerWorld[]
  /** The world selected when the dialog opens. */
  initial: string
  onConfirm: (world: string) => void
  onCancel: () => void
}

/** Which world to back up: the one choice a world backup needs. */
export function WorldBackupDialog({ open, worlds, initial, onConfirm, onCancel }: Props) {
  const [world, setWorld] = useState(initial)
  const body = useRef<HTMLDivElement>(null)
  useDialogFocus(body, '[role="combobox"]', open ? 'open' : 'closed')

  // Each opening starts from the caller's choice, not the last one picked.
  useEffect(() => {
    if (open) setWorld(initial)
  }, [open, initial])

  return (
    <Dialog open={open} onClose={onCancel} title="Back up a world" size="sm">
      <div ref={body} className="flex flex-col gap-4">
        <p className="text-text-secondary m-0">Includes its Nether and End folders.</p>
        <Combobox
          ariaLabel="World to back up"
          value={world}
          onChange={setWorld}
          options={worlds.map((w) => ({
            value: w.name,
            label: w.active ? `${w.name} (active)` : w.name,
          }))}
          placeholder="Choose a world"
        />
      </div>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button onClick={() => onConfirm(world)} disabled={!world}>
          Back up
        </Button>
      </DialogActions>
    </Dialog>
  )
}
