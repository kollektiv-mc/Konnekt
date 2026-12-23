import { useState, useRef, useCallback } from 'react'
import type { ReactNode } from 'react'
import type { ConfigField } from './inferType'
import { MC_COLORS } from '../motd'
import { optionLabel } from './optionLabel'
import { useDraft } from './useDraft'
import { MotdPreviewLine } from '../MotdLine'
import { Button } from '../../../components/ui/Button'
import { Combobox } from '../../../components/ui/Combobox'
import { FadeText } from '../../../components/ui/FadeText'
import { Icon } from '../../../components/ui/Icon'
import { FIELD_CLASS, TextInput } from '../../../components/ui/TextInput'
import { Toggle } from '../../../components/ui/Toggle'
import { Tooltip } from '../../../components/ui/Tooltip'
import { Sparkles, X } from '../../../lib/icons'

interface WidgetProps<T> {
  field: ConfigField
  onChange: (v: T) => void
  /** The value differs from the file as it was opened. */
  changed?: boolean
}

/** The 2px warning edge the board puts on a field that differs from the saved file. */
function Marked({
  changed,
  className = '',
  children,
}: {
  changed?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`relative ${className}`}>
      {children}
      {changed && <span aria-hidden className="bg-warning absolute inset-y-0 left-0 w-0.5" />}
    </div>
  )
}

/** Label on the left, control on the right: one 48px row of the form. */
function FieldRow({
  field,
  top,
  children,
}: {
  field: ConfigField
  top?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={`phone:grid-cols-2 grid min-h-12 grid-cols-[minmax(0,200px)_minmax(0,1fr)] gap-4 ${
        top ? 'items-start py-2' : 'items-center'
      }`}
    >
      <Tooltip text={field.description}>
        <span className={`text-text-secondary min-w-0 ${top ? 'py-2' : ''}`}>
          {/* Half a phone's width cuts most labels, so there they wrap. */}
          <FadeText className="phone:hidden">{field.label}</FadeText>
          <span className="desk:hidden block py-1 break-words">{field.label}</span>
        </span>
      </Tooltip>
      {children}
    </div>
  )
}

export function ToggleField({ field, onChange, changed }: WidgetProps<boolean>) {
  const on = field.value === true || field.value === 'true'
  return (
    <FieldRow field={field}>
      {/* At the row's end on a phone, where every other switch sits. */}
      <Marked changed={changed} className="phone:justify-self-end flex w-fit">
        <Toggle checked={on} onChange={onChange} label={field.label} />
      </Marked>
    </FieldRow>
  )
}

// On a phone a typed value sits at the row's end, with the switches and menus.
export function NumberField({ field, onChange, changed }: WidgetProps<number>) {
  const [draft, setDraft] = useDraft(String(field.value ?? ''))

  function commit(raw: string) {
    // Number('') is 0, and a type="number" input reports '' for anything it
    // cannot read as a number, so an emptied or mistyped field used to commit 0.
    const n = raw.trim() === '' ? Number.NaN : Number(raw)
    if (Number.isFinite(n)) {
      const clamped =
        field.min !== undefined && n < field.min
          ? field.min
          : field.max !== undefined && n > field.max
            ? field.max
            : n
      onChange(clamped)
      setDraft(String(clamped))
    } else {
      setDraft(String(field.value ?? ''))
    }
  }

  return (
    <FieldRow field={field}>
      <Marked changed={changed} className="w-55 max-w-full">
        <TextInput
          type="number"
          label={field.label}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit(e.currentTarget.value)}
          className="phone:text-right w-full [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      </Marked>
    </FieldRow>
  )
}

export function TextField({ field, onChange, changed }: WidgetProps<string>) {
  const [draft, setDraft] = useDraft(String(field.value ?? ''))
  return (
    <FieldRow field={field}>
      <Marked changed={changed} className="w-55 max-w-full">
        <TextInput
          label={field.label}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onChange(e.currentTarget.value)}
          className="phone:text-right w-full"
        />
      </Marked>
    </FieldRow>
  )
}

export function TextAreaField({ field, onChange, changed }: WidgetProps<string>) {
  const [draft, setDraft] = useDraft(String(field.value ?? ''))
  return (
    <FieldRow field={field} top>
      <Marked changed={changed}>
        <textarea
          aria-label={field.label}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => onChange(e.target.value)}
          rows={3}
          spellCheck={false}
          className={`${FIELD_CLASS} w-full resize-y`}
        />
      </Marked>
    </FieldRow>
  )
}

/**
 * A list of objects as JSON text. It commits the parsed value, never the text:
 * committing the text wrote the list into the file as one string (#929).
 */
export function JsonField({ field, onChange, changed }: WidgetProps<unknown>) {
  const value = String(field.value ?? '')
  const [draft, setDraft] = useDraft(value)
  const [invalid, setInvalid] = useState(false)

  function commit(text: string) {
    if (text === value) {
      setInvalid(false)
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      setInvalid(true)
      return
    }
    setInvalid(false)
    onChange(parsed)
  }

  return (
    <FieldRow field={field} top>
      <div className="min-w-0">
        <Marked changed={changed}>
          <textarea
            aria-label={field.label}
            aria-invalid={invalid}
            value={draft}
            readOnly={field.readOnly}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => commit(e.target.value)}
            rows={6}
            spellCheck={false}
            className={`${FIELD_CLASS} w-full resize-y font-mono text-xs`}
          />
        </Marked>
        {invalid && <p className="text-danger m-0 pt-1">Not valid JSON</p>}
      </div>
    </FieldRow>
  )
}

export function SelectField({ field, onChange, changed }: WidgetProps<string>) {
  const options = (field.options ?? []).map((o) => ({ value: o, label: optionLabel(o) }))
  return (
    <FieldRow field={field}>
      <Marked changed={changed} className="w-55 max-w-full">
        <Combobox
          value={String(field.value ?? '')}
          onChange={onChange}
          options={options}
          ariaLabel={field.label}
        />
      </Marked>
    </FieldRow>
  )
}

export function ChipListField({ field, onChange, changed }: WidgetProps<string[]>) {
  const items = Array.isArray(field.value) ? (field.value as string[]) : []
  const [draft, setDraft] = useState('')

  function add() {
    const val = draft.trim()
    if (!val || items.includes(val)) return
    onChange([...items, val])
    setDraft('')
  }

  return (
    <FieldRow field={field} top>
      <Marked changed={changed} className="flex flex-wrap items-center gap-1.5">
        {items.map((item, idx) => (
          <span
            key={idx}
            className="bg-hover text-text-primary flex items-center gap-1.5 py-1 pr-1.5 pl-2.5"
          >
            {String(item)}
            <button
              type="button"
              aria-label={`Remove ${String(item)}`}
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="text-text-muted hover:text-text-primary cursor-pointer bg-transparent"
            >
              <Icon icon={X} size="xs" />
            </button>
          </span>
        ))}
        <TextInput
          label={`Add to ${field.label}`}
          value={draft}
          placeholder="Add"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          className="w-32 py-1!"
        />
      </Marked>
    </FieldRow>
  )
}

/* ── MOTD builder ─────────────────────────────────────────── */

const FORMAT_BUTTONS: Array<{ code: string; label: string; name: string; className?: string }> = [
  { code: '§l', label: 'B', name: 'Bold', className: 'font-bold' },
  { code: '§o', label: 'I', name: 'Italic', className: 'italic' },
  { code: '§n', label: 'U', name: 'Underline', className: 'underline' },
  { code: '§m', label: 'S', name: 'Strikethrough', className: 'line-through' },
]

function splitMotd(raw: string): [string, string] {
  const idx = raw.indexOf('\\n')
  if (idx === -1) return [raw, '']
  return [raw.slice(0, idx), raw.slice(idx + 2)]
}

export function MotdField({ field, onChange, changed }: WidgetProps<string>) {
  const rawValue = String(field.value ?? '')
  const [expanded, setExpanded] = useState(false)

  const [lines, setLines] = useState(() => splitMotd(rawValue))
  const [seen, setSeen] = useState(rawValue)
  // Follow the file when the value changes under the builder (Discard, a reload).
  if (seen !== rawValue) {
    setSeen(rawValue)
    setLines(splitMotd(rawValue))
  }
  const [l1, l2] = lines
  const l1Ref = useRef<HTMLInputElement>(null)
  const l2Ref = useRef<HTMLInputElement>(null)
  const focusedLine = useRef<1 | 2>(1)

  const emit = useCallback(
    (a: string, b: string) => {
      setLines([a, b])
      onChange(b ? a + '\\n' + b : a)
    },
    [onChange],
  )

  function insertCode(code: string) {
    const isL1 = focusedLine.current === 1
    const input = (isL1 ? l1Ref : l2Ref).current
    const val = isL1 ? l1 : l2
    const start = input?.selectionStart ?? val.length
    const end = input?.selectionEnd ?? start
    const next = val.slice(0, start) + code + val.slice(end)
    emit(isL1 ? next : l1, isL1 ? l2 : next)

    if (input) {
      requestAnimationFrame(() => {
        input.focus()
        const pos = start + code.length
        input.setSelectionRange(pos, pos)
      })
    }
  }

  const lineInputs = [
    { label: 'Line 1', val: l1, ref: l1Ref, line: 1 as const, placeholder: 'A Minecraft Server' },
    { label: 'Line 2', val: l2, ref: l2Ref, line: 2 as const, placeholder: 'Optional' },
  ]

  return (
    <div className="flex flex-col gap-2 py-2">
      <span className="text-text-secondary">{field.label}</span>
      <Marked changed={changed} className="flex items-stretch gap-1.5">
        <button
          type="button"
          aria-label={`${field.label}, edit`}
          onClick={() => setExpanded(true)}
          className="bg-canvas min-w-0 flex-1 cursor-text px-3 py-2 text-left"
        >
          <FadeText>
            <MotdPreviewLine raw={l1} placeholder="A Minecraft Server" />
          </FadeText>
          {expanded && (
            <FadeText>
              <MotdPreviewLine raw={l2} placeholder=" " />
            </FadeText>
          )}
        </button>
        <Button onClick={() => setExpanded((o) => !o)}>{expanded ? 'Done' : 'Edit'}</Button>
      </Marked>

      {expanded && (
        <div className="flex flex-col gap-3 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {MC_COLORS.map(({ code, hex, label }) => (
              <button
                key={code}
                type="button"
                aria-label={label}
                onClick={() => insertCode(`§${code}`)}
                className={`size-6 shrink-0 cursor-pointer hover:opacity-80 ${
                  hex === '#000000' ? 'ring-hairline' : ''
                }`}
                // eslint-disable-next-line no-restricted-syntax -- per-swatch color from the MC_COLORS data table; can't be static Tailwind classes
                style={{ background: hex }}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {FORMAT_BUTTONS.map(({ code, label, name, className }) => (
              <Button
                key={code}
                aria-label={name}
                onClick={() => insertCode(code)}
                className={`w-8 px-0! ${className ?? ''}`}
              >
                {label}
              </Button>
            ))}
            <Button aria-label="Obfuscated" onClick={() => insertCode('§k')} className="w-8 px-0!">
              <Icon icon={Sparkles} size="xs" className="mx-auto" />
            </Button>
            <Button onClick={() => insertCode('§r')}>Reset</Button>
          </div>
          <div className="flex flex-col gap-2">
            {lineInputs.map(({ label, val, ref, line, placeholder }) => (
              <TextInput
                key={label}
                ref={ref}
                label={label}
                value={val}
                placeholder={placeholder}
                onChange={(e) =>
                  emit(line === 1 ? e.target.value : l1, line === 2 ? e.target.value : l2)
                }
                onFocus={() => {
                  focusedLine.current = line
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
