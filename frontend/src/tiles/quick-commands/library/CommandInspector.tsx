import { Button } from '../../../components/ui/Button'
import { FIELD_CLASS, TextInput } from '../../../components/ui/TextInput'
import { FormField } from '../../../components/ui/FormField'
import {
  Field,
  Fields,
  Inspector,
  InspectorActions,
  InspectorTitle,
} from '../../../components/ui/Inspector'
import type { PhoneDetail } from '../../../components/ui/Inspector'
import type { CommandButton } from '../../../stores/useCommandsStore'
import { draftPatch, type Draft } from './draft'

interface CommandInspectorProps {
  item: CommandButton
  draft: Draft | undefined
  locked: boolean
  onDraft: (draft: Draft | null) => void
  onSave: (patch: Partial<CommandButton>) => void
  onRun: () => void
  onRemove: () => void
  onDuplicate: () => void
  onAcknowledge: () => void
  onUnlink: () => void
  /** On a phone the inspector is a page a cell opens (`Inspector`'s `detail`). */
  detail?: PhoneDetail
}

const CODE = 'bg-canvas p-3 font-mono text-xs leading-[1.6] break-words'

const LINK_STATUS = {
  ok: { text: 'Up to date', tone: '' },
  changed: { text: 'Updated', tone: 'text-warning' },
  broken: { text: 'Unlinked in Kommands', tone: 'text-warning' },
} as const

/**
 * The selected command, always the page's right column.
 *
 * A linked command shows Kommands' text as text. Its label and command are
 * Kommands', and an edit here would either be undone by the next sync or stop
 * the link meaning anything, so it offers a copy instead: the same text under
 * this server's own identity.
 *
 * `kind` is deliberately not editable. A `lifecycle` value is one of a fixed set
 * the frontend dispatches on and a `special` value names a dialog, so retyping
 * either would produce a button that does nothing.
 */
export function CommandInspector({
  item,
  draft,
  locked,
  onDraft,
  onSave,
  onRun,
  onRemove,
  onDuplicate,
  onAcknowledge,
  onUnlink,
  detail,
}: CommandInspectorProps) {
  const linked = item.link !== undefined
  const editsValue = item.kind === 'cmd' && !linked
  const current = draft ?? { label: item.label, value: item.value }
  const changes =
    Number(current.label !== item.label) + Number(editsValue && current.value !== item.value)
  const patch = draftPatch(item, current)

  const edit = (next: Draft) =>
    onDraft(next.label === item.label && next.value === item.value ? null : next)

  const save = () => {
    if (patch) onSave(patch)
  }

  const status = item.link
    ? (LINK_STATUS[item.link.status as keyof typeof LINK_STATUS] ?? null)
    : null
  let sub: string | undefined
  if (linked) sub = 'From Kommands'
  else if (item.kind === 'lifecycle') sub = 'Server'

  return (
    <Inspector detail={detail}>
      <InspectorTitle sub={sub}>{item.label}</InspectorTitle>

      {linked ? (
        <>
          <div className={CODE}>{item.value}</div>
          <Fields>
            <Field label="Source">Kommands</Field>
            {status && (
              <Field label="Status">
                <span className={status.tone}>{status.text}</span>
              </Field>
            )}
          </Fields>
        </>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <FormField label="Name">
            <TextInput
              label="Name"
              value={current.label}
              onChange={(e) => edit({ ...current, label: e.target.value })}
            />
          </FormField>
          {editsValue && (
            <FormField label="Command">
              <textarea
                value={current.value}
                rows={3}
                spellCheck={false}
                onChange={(e) => edit({ ...current, value: e.target.value })}
                className={`${FIELD_CLASS} resize-none font-mono text-xs leading-[1.55]`}
              />
            </FormField>
          )}
          {changes > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-text-secondary">
                {changes} unsaved {changes === 1 ? 'change' : 'changes'}
              </span>
              <div className="flex gap-1.5">
                <Button variant="quiet" onClick={() => onDraft(null)}>
                  Discard
                </Button>
                <Button type="submit" disabled={!patch}>
                  Save
                </Button>
              </div>
            </div>
          )}
        </form>
      )}

      <InspectorActions>
        <Button size="lg" onClick={onRun} disabled={locked}>
          Run
        </Button>
        {item.link?.status === 'changed' && (
          <Button size="lg" onClick={onAcknowledge}>
            Got it
          </Button>
        )}
        {item.link?.status === 'broken' && (
          <Button size="lg" onClick={onUnlink}>
            Keep as own
          </Button>
        )}
        {linked && (
          <Button size="lg" onClick={onDuplicate}>
            Make a copy
          </Button>
        )}
        <Button size="lg" variant="danger-quiet" onClick={onRemove}>
          Remove
        </Button>
      </InspectorActions>
    </Inspector>
  )
}
