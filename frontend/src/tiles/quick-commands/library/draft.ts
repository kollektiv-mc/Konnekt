import type { CommandButton } from '../../../stores/useCommandsStore'

/** The unsaved text of the two editable fields. */
export interface Draft {
  label: string
  value: string
}

/**
 * What saving a draft changes, or null when there is nothing to save or the
 * draft is not valid. A linked or non-`cmd` command keeps its text.
 */
export function draftPatch(item: CommandButton, draft: Draft): Partial<CommandButton> | null {
  const editsValue = item.kind === 'cmd' && item.link === undefined
  const label = draft.label.trim()
  const value = draft.value.trim()
  if (label === '' || (editsValue && value === '')) return null
  const patch: Partial<CommandButton> = {}
  if (draft.label !== item.label) patch.label = label
  if (editsValue && draft.value !== item.value) patch.value = value
  return Object.keys(patch).length > 0 ? patch : null
}
