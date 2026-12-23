import type { CSSProperties } from 'react'
import { FadeText } from '../../../components/ui/FadeText'
import type { Offset, SortableHandleProps } from '../../../hooks/useSortable'
import type { CommandButton } from '../../../stores/useCommandsStore'

interface CommandCellProps {
  item: CommandButton
  selected: boolean
  /** How far this cell has been dragged, while it is the one being dragged. */
  lift: Offset | null
  /** How far this cell has moved aside for one being dragged, or null. */
  shift: Offset | null
  cellRef: (el: HTMLElement | null) => void
  handleProps: SortableHandleProps
  onSelect: () => void
}

/** What a linked command says under its name when it needs a look. */
function linkNote(item: CommandButton): string | null {
  if (item.link?.status === 'changed') return 'Updated'
  if (item.link?.status === 'broken') return 'Unlinked'
  return null
}

function translate(offset: Offset | null): CSSProperties | undefined {
  return offset ? { transform: `translate(${offset.dx}px, ${offset.dy}px)` } : undefined
}

/**
 * One command in a section's grid. Pressing selects it, which shows it in the
 * inspector; the cell is also its own drag handle, and Alt with an arrow key
 * moves it one place.
 */
export function CommandCell({
  item,
  selected,
  lift,
  shift,
  cellRef,
  handleProps,
  onSelect,
}: CommandCellProps) {
  const note = linkNote(item)
  const { onKeyDown, ...pointer } = handleProps
  return (
    <button
      type="button"
      ref={cellRef}
      {...pointer}
      onKeyDown={(e) => e.altKey && onKeyDown(e)}
      onClick={onSelect}
      aria-pressed={selected}
      className={`phone:min-h-11 phone:touch-auto phone:flex-row phone:items-center phone:justify-start phone:gap-3 phone:py-2 flex min-w-0 cursor-pointer touch-none flex-col justify-center p-3 text-left ${
        item.kind === 'lifecycle' && item.value === 'force-stop' ? 'text-danger' : ''
      } ${
        lift
          ? 'bg-active-surface relative z-10 transition-none'
          : `duration-fast transition-[transform,background-color] ${
              // On a phone the open detail page is the selection.
              selected ? 'desk:bg-active-surface desk:ring-hairline' : 'hover:bg-hover'
            }`
      }`}
      // eslint-disable-next-line no-restricted-syntax -- a cell follows the pointer or slides aside for one; a per-frame offset has no class
      style={translate(lift ?? shift)}
    >
      <FadeText>{item.label}</FadeText>
      {note && <span className="text-warning phone:mt-0 phone:ml-auto mt-1 shrink-0">{note}</span>}
    </button>
  )
}
