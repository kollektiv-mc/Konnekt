import { useMemo, useState } from 'react'
import type { ConfigField } from './inferType'
import { parsePropertiesFields, applyPropertyEdit } from './parseProperties'
import { parseYamlFields, applyYamlEdit } from './parseYaml'
import { parseJsonFields, applyJsonEdit } from './parseJson'
import { parseTomlFields, applyTomlEdit } from './parseToml'
import {
  ToggleField,
  NumberField,
  TextField,
  TextAreaField,
  JsonField,
  SelectField,
  ChipListField,
  MotdField,
} from './widgets'
import { snapshot, splitColumns } from './formLayout'
import { Icon } from '../../../components/ui/Icon'
import { ChevronDown, ChevronRight } from '../../../lib/icons'

interface Props {
  format: string
  content: string
  /** The file as opened, for marking the fields that differ from it. */
  original: string
  onChange: (newContent: string) => void
}

function parseFields(format: string, content: string): ConfigField[] {
  try {
    if (format === 'properties') return parsePropertiesFields(content)
    if (format === 'yaml') return parseYamlFields(content)
    if (format === 'json') return parseJsonFields(content)
    if (format === 'toml') return parseTomlFields(content)
  } catch {
    // leave fields empty; form shows "No fields detected"
  }
  return []
}

interface FieldProps {
  field: ConfigField
  before: Map<string, string>
  depth: number
  onEdit: (path: (string | number)[], value: unknown) => void
}

function FormField({ field, before, depth, onEdit }: FieldProps) {
  const [open, setOpen] = useState(true)

  if (field.type === 'section') {
    return (
      <section className={depth === 0 ? 'pt-6 first:pt-0' : 'pt-3'}>
        <h3
          className={`m-0 pb-1 text-base font-semibold ${depth === 0 ? 'text-text-primary' : 'text-text-secondary'}`}
        >
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="group flex cursor-pointer items-center gap-1.5 bg-transparent p-0 text-left font-semibold"
          >
            {field.label}
            <Icon
              icon={open ? ChevronDown : ChevronRight}
              size="xs"
              className={`text-text-muted transition-opacity ${open ? 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100' : ''}`}
            />
          </button>
        </h3>
        {open && (
          <div className={depth === 0 ? '' : 'pl-4'}>
            {field.children?.map((child, i) => (
              <FormField key={i} field={child} before={before} depth={depth + 1} onEdit={onEdit} />
            ))}
          </div>
        )}
      </section>
    )
  }

  const changed = before.get(JSON.stringify(field.path)) !== JSON.stringify(field.value)
  const edit = (value: unknown) => onEdit(field.path, value)
  const props = { field, changed }

  if (field.type === 'boolean') return <ToggleField {...props} onChange={edit} />
  if (field.type === 'number') return <NumberField {...props} onChange={edit} />
  if (field.type === 'enum') return <SelectField {...props} onChange={edit} />
  if (field.type === 'list') return <ChipListField {...props} onChange={edit} />
  if (field.type === 'text') return <TextAreaField {...props} onChange={edit} />
  if (field.type === 'json') return <JsonField {...props} onChange={edit} />
  if (field.type === 'motd') return <MotdField {...props} onChange={edit} />
  return <TextField {...props} onChange={edit} />
}

export function ConfigForm({ format, content, original, onChange }: Props) {
  const fields = useMemo(() => parseFields(format, content), [format, content])
  const before = useMemo(() => snapshot(parseFields(format, original)), [format, original])
  const [left, right] = useMemo(() => splitColumns(fields), [fields])

  function handleEdit(path: (string | number)[], value: unknown) {
    try {
      let newContent: string
      if (format === 'properties') {
        newContent = applyPropertyEdit(content, String(path[0]), value)
      } else if (format === 'yaml') {
        newContent = applyYamlEdit(content, path, value)
      } else if (format === 'json') {
        newContent = applyJsonEdit(content, path, value)
      } else if (format === 'toml') {
        newContent = applyTomlEdit(content, path, value)
      } else {
        return
      }
      onChange(newContent)
    } catch (e) {
      console.error('Config edit failed', e)
    }
  }

  if (fields.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-text-muted">No fields detected</span>
      </div>
    )
  }

  return (
    <div className="-mx-6 h-full overflow-y-auto px-6 pb-4 max-sm:-mx-4 max-sm:px-4">
      <div className="grid grid-cols-2 items-start gap-x-8 max-sm:grid-cols-1">
        {[left, right].map((column, c) => (
          <div key={c} className="min-w-0 pt-3">
            {column.map((f, i) => (
              <FormField key={i} field={f} before={before} depth={0} onEdit={handleEdit} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
