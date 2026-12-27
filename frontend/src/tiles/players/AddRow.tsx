import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { TextInput } from '../../components/ui/TextInput'

interface Props {
  /** What to type, as the field's name and placeholder. */
  label: string
  action: string
  disabled: boolean
  /** Resolves to whether it went through; the text stays when it did not. */
  onAdd: (value: string) => Promise<boolean>
}

/** A field and its button, to put someone on a list who is not on the roster. */
export function AddRow({ label, action, disabled, onAdd }: Props) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const text = value.trim()

  return (
    <form
      className="phone:ml-0 phone:w-full ml-auto flex w-66 items-stretch gap-1.5"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!text || busy) return
        setBusy(true)
        if (await onAdd(text)) setValue('')
        setBusy(false)
      }}
    >
      <TextInput
        label={label}
        placeholder={label}
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        className="flex-1 py-1.5!"
      />
      <Button type="submit" disabled={disabled || busy || !text} className="phone:min-h-11">
        {action}
      </Button>
    </form>
  )
}
