import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { Edge } from '@xyflow/react'
import type { models } from '../../../../wailsjs/go/models'
import type { NodeData } from './graphMapping'
import { Combobox } from '../../../components/ui/Combobox'
import { FadeText } from '../../../components/ui/FadeText'
import { DestinationField } from './DestinationField'
import { TextInput } from '../../../components/ui/TextInput'
import { Toggle } from '../../../components/ui/Toggle'

interface Props {
  nodeId: string
  data: NodeData
  def: models.BlockDef | undefined
  edges: Edge[]
  onChange: (key: string, value: unknown) => void
}

/**
 * Whether a field is drawn. A field with `showWhen` follows the field it names:
 * that field's stored value, or its default where nothing is stored yet, must be
 * one of the listed values. A hidden field is only not drawn, so the value it
 * holds stays in the node's config.
 */
function isShown(
  field: models.ConfigField,
  schema: models.ConfigField[],
  config: Record<string, unknown> | undefined,
): boolean {
  const when = field.showWhen
  if (!when) return true
  const controller = schema.find((f) => f.key === when.key)
  const current = config?.[when.key] ?? controller?.default ?? ''
  return when.values.includes(String(current))
}

/**
 * Groups the shown fields into lines. Consecutive fields that share a non-empty
 * `row` go on one line in equal columns; any other field is a line of its own.
 */
function toLines(fields: models.ConfigField[]): models.ConfigField[][] {
  const lines: models.ConfigField[][] = []
  for (const field of fields) {
    const last = lines[lines.length - 1]
    if (field.row && last && last[0].row === field.row) last.push(field)
    else lines.push([field])
  }
  return lines
}

interface FieldControlProps {
  field: models.ConfigField
  val: unknown
  isWired: boolean
  onChange: (key: string, value: unknown) => void
}

function Labelled({
  label,
  required,
  children,
}: {
  label: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-text-secondary">
        {label}
        {required && <span className="text-danger">*</span>}
      </span>
      {children}
    </div>
  )
}

/** One config field: its label and the control for its type. */
function FieldControl({ field, val, isWired, onChange }: FieldControlProps) {
  const options = (field.options ?? []).map((o) => ({ value: o.value, label: o.label }))
  const set = (v: unknown) => onChange(field.key, v)

  // An unwired bool is a switch beside its label.
  if (field.type === 'bool' && !isWired) {
    return (
      <div className="text-text-secondary flex min-w-0 items-center justify-between gap-3">
        <span className="min-w-0">
          <FadeText>{field.label}</FadeText>
        </span>
        <Toggle checked={Boolean(val)} onChange={set} label={field.label} />
      </div>
    )
  }

  let control: ReactNode
  if (isWired) {
    // A data edge supplies the value, so the field only says so.
    control = <div className="bg-canvas text-text-muted px-3 py-2">Wired</div>
  } else if (field.type === 'select') {
    control = (
      <Combobox
        value={String(val)}
        onChange={(v) => set(v)}
        options={options}
        ariaLabel={field.label}
      />
    )
  } else if (field.type === 'destination') {
    control = (
      <DestinationField
        optional={!field.required}
        value={String(val)}
        onChange={(v) => set(v)}
        ariaLabel={field.label}
      />
    )
  } else if (field.type === 'attribute') {
    control = (
      <Combobox
        value={String(val)}
        onChange={(v) => set(v)}
        options={options}
        ariaLabel={field.label}
        freeText
      />
    )
  } else if (field.type === 'number') {
    control = (
      <TextInput
        type="number"
        label={field.label}
        value={val === '' ? '' : Number(val)}
        onChange={(e) => set(e.target.value === '' ? '' : Number(e.target.value))}
      />
    )
  } else if (field.type === 'command') {
    // A literal command is the one mono field; the wrapper sets the face the
    // Combobox's textarea and its list inherit.
    control = (
      <div className="font-mono text-xs">
        <Combobox
          value={String(val)}
          onChange={(v) => set(v)}
          options={options}
          ariaLabel={field.label}
          freeText
          multiline
        />
      </div>
    )
  } else {
    control = (
      <TextInput label={field.label} value={String(val)} onChange={(e) => set(e.target.value)} />
    )
  }

  return <Labelled label={field.label}>{control}</Labelled>
}

export function NodeConfigPanel({ nodeId, data, def, edges, onChange }: Props) {
  // Keys that are wired via a data edge: shown as read-only.
  const wiredKeys = useMemo(() => {
    return new Set(
      edges
        .filter((e) => e.target === nodeId && (e.data as { kind?: string })?.kind === 'data')
        .map((e) => (e.targetHandle ?? '').replace('data:', '')),
    )
  }, [edges, nodeId])

  if (!def) return <p className="text-text-muted m-0">Unknown block type</p>

  const fields = (def.configSchema ?? []).filter((f) => f.key !== '_collapsed')
  const shown = fields.filter((f) => isShown(f, fields, data.config))

  if (fields.length === 0) return <p className="text-text-muted m-0">No settings</p>

  return (
    <div className="flex flex-col gap-3">
      {toLines(shown).map((line) => (
        <div
          key={line.map((f) => f.key).join('+')}
          data-row={line[0].row || undefined}
          className="grid auto-cols-fr grid-flow-col gap-3"
        >
          {line.map((field) => (
            <FieldControl
              key={field.key}
              field={field}
              val={data.config?.[field.key] ?? field.default ?? ''}
              isWired={wiredKeys.has(field.key)}
              onChange={onChange}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
