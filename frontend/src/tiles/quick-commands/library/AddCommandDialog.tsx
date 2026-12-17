import { useRef, useState } from 'react'
import { useDialogFocus } from '../../../hooks/useDialogFocus'
import { Button } from '../../../components/ui/Button'
import { Dialog, DialogActions } from '../../../components/ui/Dialog'
import { FormField } from '../../../components/ui/FormField'
import { TextInput } from '../../../components/ui/TextInput'
import { PRESETS, makeItem } from '../../../components/commands/presets'
import type { CommandButton } from '../../../stores/useCommandsStore'

interface AddCommandDialogProps {
  open: boolean
  onClose: () => void
  onAdd: (item: CommandButton) => void
}

/** Type a command, or start from one of the presets. */
export function AddCommandDialog({ open, onClose, onAdd }: AddCommandDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title="Add command" size="sm">
      <AddCommandForm onClose={onClose} onAdd={onAdd} />
    </Dialog>
  )
}

// Inside the dialog so the fields start empty each time it opens.
function AddCommandForm({ onClose, onAdd }: Omit<AddCommandDialogProps, 'open'>) {
  const [name, setName] = useState('')
  const [command, setCommand] = useState('')
  const cmd = command.trim()
  const root = useRef<HTMLDivElement>(null)
  useDialogFocus(root, 'input', 'add')

  return (
    <div ref={root} className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!cmd) return
          onAdd(makeItem({ label: name.trim() || cmd, kind: 'cmd', value: cmd }))
          onClose()
        }}
      >
        <FormField label="Command">
          <TextInput
            mono
            label="Command"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="say Hello"
          />
        </FormField>
        <FormField label="Name">
          <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="accent" disabled={!cmd}>
            Add
          </Button>
        </DialogActions>
      </form>
      <div className="flex flex-col gap-1.5">
        <span className="text-text-secondary">Presets</span>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((p) => (
            <Button
              key={p.label}
              onClick={() => {
                onAdd(makeItem(p))
                onClose()
              }}
              className="text-left"
            >
              {p.label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
