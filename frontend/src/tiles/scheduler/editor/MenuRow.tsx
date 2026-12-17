import type { ReactNode } from 'react'
import { Icon } from '../../../components/ui/Icon'
import { Check } from '../../../lib/icons'
import { NO_GRAPH_KEYS } from './blockMeta'

interface MenuRowProps {
  label: string
  onClick: () => void
  /** The key chord that does the same, shown quietly at the row's right edge. */
  shortcut?: string
  disabled?: boolean
  /** A destructive row, in the danger colour. */
  danger?: boolean
  /** The current choice in a list: a check at the right and `aria-current`. */
  active?: boolean
  /** Whatever ends the row in place of a shortcut, such as a fly-out's chevron. */
  trailing?: ReactNode
  /** The row opens a fly-out; `expanded` says whether it is open. */
  hasPopup?: boolean
  expanded?: boolean
  /** Makes the row a switch and says whether it is on: a check at the right. */
  checked?: boolean
  onKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>) => void
}

/**
 * One row of a menu, 33px high (a 17px line, as the Graph boards set it): a label at the left and
 * a shortcut, check or chevron at the right. A button, so it is focusable and
 * named; the hover is a utility rather than a style write on enter and leave
 * (#279), and a disabled row drops its hover so it does not look pressable.
 *
 * Each row carries NO_GRAPH_KEYS itself rather than leaning on the toolbar
 * above it: React Flow binds Delete and Backspace to the document, a button is
 * not an input to it, and these rows are used where the toolbar is not the
 * ancestor (the block's right-click menu, #181).
 */
export function MenuRow({
  label,
  onClick,
  shortcut,
  disabled = false,
  danger = false,
  active = false,
  trailing,
  hasPopup = false,
  expanded,
  checked,
  onKeyDown,
}: MenuRowProps) {
  // A row whose fly-out is open stays lit, so the fly-out says which row it is from.
  const surface = expanded ? 'bg-hover' : 'bg-transparent enabled:hover:bg-hover'
  const marked = active || checked === true
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-haspopup={hasPopup ? 'menu' : undefined}
      aria-expanded={hasPopup ? (expanded ?? false) : undefined}
      aria-current={active || undefined}
      role={checked === undefined ? undefined : 'switch'}
      aria-checked={checked}
      onKeyDown={onKeyDown}
      // The default arrow, here and on the bar: a button in the editor does not
      // change the cursor (#697).
      className={`duration-fast flex w-full items-center justify-between gap-4 px-3 py-2 text-left leading-[17px] whitespace-nowrap transition-colors disabled:opacity-40 ${
        danger ? 'text-danger' : 'text-text-primary'
      } ${surface} ${NO_GRAPH_KEYS}`}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {shortcut && <span className="text-text-muted shrink-0">{shortcut}</span>}
      {marked && <Icon icon={Check} size="xs" className="text-text-muted shrink-0" />}
      {trailing && <span className="text-text-muted flex shrink-0 items-center">{trailing}</span>}
    </button>
  )
}

/** The line between groups of rows: 1px, with 4px above and below. */
export function MenuDivider() {
  return <div role="separator" className="bg-active-surface my-1 h-px" />
}
