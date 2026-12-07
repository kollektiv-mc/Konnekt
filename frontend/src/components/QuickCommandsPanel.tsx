import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { FadeText } from './ui/FadeText'
import { FillList } from './ui/FillList'
import { Tooltip } from './ui/Tooltip'
import { TileMeta } from '../tiles/TileWrapper'
import { useTileShape } from '../tiles/TileWrapper/useTileShape'
import type { CommandButton } from '../stores/useCommandsStore'
import { RunnerDialogs, RunnerStatus } from './commands/CommandDialogs'
import { useCommandRunner } from './commands/useCommandRunner'

interface QuickCommandsPanelProps {
  serverId: string
}

const ROW_HEIGHT = 32
const CHIP_HEIGHT = 30
const CHIP_GAP = 4

/** The name column of a row, by shape: the Column face has no command beside it. */
const ROW_COLUMNS = {
  column: 'grid-cols-1',
  card: 'grid-cols-[112px_minmax(0,1fr)]',
  wide: 'grid-cols-[128px_minmax(0,1fr)]',
} as const

/**
 * The face of the Commands tile (docs/design/app/tile-sizes/Commands.dc.html):
 * press a command and it goes to the server. Adding, editing and reordering
 * are the page's job.
 *
 * Column and Card list the commands, the command text starting in one aligned
 * column after the name. Wide splits the list into two columns that start and
 * end on the same lines. Strip has no room for rows and wraps the names as
 * chips.
 *
 * The button list lives in `useCommandsStore`, not here: the page and the face
 * are mounted at the same time and would otherwise hold two lists.
 */
export function QuickCommandsPanel({ serverId }: QuickCommandsPanelProps) {
  const runner = useCommandRunner(serverId)
  const { items, run, locked } = runner
  const shape = useTileShape()

  let list: ReactNode
  if (items.length === 0) {
    list = <div className="text-text-muted">No commands</div>
  } else if (shape === 'strip') {
    list = <ChipList items={items} onRun={run} isLocked={locked} />
  } else if (shape === 'wide') {
    list = <TwoColumns items={items} onRun={run} isLocked={locked} />
  } else {
    list = (
      <RowList
        items={items}
        columns={ROW_COLUMNS[shape === 'column' ? 'column' : 'card']}
        {...{ onRun: run, isLocked: locked }}
      />
    )
  }

  return (
    <>
      <TileMeta>{items.length}</TileMeta>
      {list}
      <RunnerStatus runner={runner} />
      <RunnerDialogs runner={runner} />
    </>
  )
}

interface ListProps {
  items: readonly CommandButton[]
  onRun: (item: CommandButton) => void
  isLocked: (item: CommandButton) => boolean
}

function RowList({ items, columns, onRun, isLocked }: ListProps & { columns: string }) {
  return (
    <FillList items={items} rowHeight={ROW_HEIGHT} keyOf={(item) => item.id}>
      {(item) => <Row item={item} columns={columns} onRun={onRun} isLocked={isLocked} />}
    </FillList>
  )
}

/**
 * Wide: the first column takes as many rows as the tile has, the second the
 * rest. Each is a `FillList`, so the second reads "N more" when it overflows.
 */
function TwoColumns({ items, onRun, isLocked }: ListProps) {
  const [box, rows] = useRowsFit(ROW_HEIGHT, 0)
  const first = items.slice(0, rows)
  const second = items.slice(rows)
  return (
    <div ref={box} className="flex min-h-0 flex-1 gap-10">
      {[first, second].map((half, i) => (
        <div key={i} className="flex min-h-0 min-w-0 flex-1 flex-col">
          <FillList items={half} rowHeight={ROW_HEIGHT} keyOf={(item) => item.id}>
            {(item) => (
              <Row item={item} columns={ROW_COLUMNS.wide} onRun={onRun} isLocked={isLocked} />
            )}
          </FillList>
        </div>
      ))}
    </div>
  )
}

function Row({
  item,
  columns,
  onRun,
  isLocked,
}: { item: CommandButton; columns: string } & Pick<ListProps, 'onRun' | 'isLocked'>) {
  const command = item.kind === 'cmd' ? item.value : null
  const button = (
    <button
      type="button"
      onClick={() => onRun(item)}
      disabled={isLocked(item)}
      className={`duration-fast enabled:hover:bg-hover -mx-2 grid h-full min-w-0 flex-1 cursor-pointer items-center gap-x-4 px-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${columns}`}
    >
      <FadeText>{item.label}</FadeText>
      {command !== null && columns !== ROW_COLUMNS.column && (
        <FadeText className="text-text-muted text-1xs font-mono">{command}</FadeText>
      )}
    </button>
  )
  // Without the command beside it, the command is the hint.
  return columns === ROW_COLUMNS.column ? <Tooltip text={command}>{button}</Tooltip> : button
}

/** Strip: the names wrapped as chips, as many whole lines as fit. */
function ChipList({ items, onRun, isLocked }: ListProps) {
  const [box, rows] = useRowsFit(CHIP_HEIGHT, CHIP_GAP)
  return (
    <div ref={box} className="min-h-0 flex-1">
      <div
        className="-ml-2 flex flex-wrap content-start gap-1 overflow-hidden"
        // eslint-disable-next-line no-restricted-syntax -- whole chip lines only, from the measured room
        style={{ height: rows * (CHIP_HEIGHT + CHIP_GAP) - CHIP_GAP }}
      >
        {items.map((item) => (
          <Tooltip key={item.id} text={item.kind === 'cmd' ? item.value : null}>
            <button
              type="button"
              onClick={() => onRun(item)}
              disabled={isLocked(item)}
              className="duration-fast enabled:hover:bg-hover h-[30px] cursor-pointer px-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40"
            >
              {item.label}
            </button>
          </Tooltip>
        ))}
      </div>
    </div>
  )
}

/** How many rows of `rowHeight` fit in the element the returned ref is put on. */
function useRowsFit(rowHeight: number, gap: number) {
  const box = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState(0)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () =>
      setRows(Math.max(0, Math.floor((el.clientHeight + gap) / (rowHeight + gap))))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [rowHeight, gap])
  return [box, rows] as const
}
