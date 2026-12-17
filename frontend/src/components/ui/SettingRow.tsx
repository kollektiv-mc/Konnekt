import type { ReactNode } from 'react'
import { FadeText } from './FadeText'
import { Toggle } from './Toggle'

/**
 * A setting as the Settings boards draw it: its label in secondary text with
 * the control under it. `note` reports what the setting is doing right now (a
 * missing prerequisite, a value it is overridden to), never what it is for.
 */
export function SettingRow({
  label,
  note,
  children,
}: {
  label: string
  note?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="text-text-secondary">{label}</span>
      {children}
      {note && <span className="text-text-muted text-xs">{note}</span>}
    </div>
  )
}

/** A titled run of rows ("Access", "Approved devices"), with a hairline between rows. */
export function SettingGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      {title && <h3 className="text-text-secondary m-0 mb-1 text-base font-semibold">{title}</h3>}
      {children}
    </div>
  )
}

/**
 * One row of a group: the label (and a one-line `sub` under it) on the left,
 * whatever acts on it on the right. A long sub fades out instead of wrapping.
 */
export function ListRow({
  label,
  sub,
  children,
}: {
  label: ReactNode
  sub?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="border-border-subtle border-b-hairline flex min-h-11 items-center gap-3 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <FadeText>{label}</FadeText>
        {sub !== undefined && sub !== null && (
          <FadeText className="text-text-muted text-xs">{sub}</FadeText>
        )}
      </div>
      {children}
    </div>
  )
}

/** A switch with its label on the left, as in the Remote Access board. */
export function ToggleRow({
  label,
  ariaLabel,
  sub,
  checked,
  disabled,
  onChange,
}: {
  label: string
  /** Where two rows share a label, the name assistive tech hears. */
  ariaLabel?: string
  sub?: string
  checked: boolean
  disabled?: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <ListRow label={label} sub={sub}>
      <Toggle
        label={ariaLabel ?? label}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
    </ListRow>
  )
}
