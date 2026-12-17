import type { ReactNode } from 'react'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { Panel } from '../../components/ui/Panel'
import { useUiStore } from '../../stores/useUiStore'

interface Props {
  /** Registry id of the tile this section reports on, and the one its header opens. */
  tileId: string
  label: string
  /** The line at the right of the header: a count, a range. */
  meta?: ReactNode
  className?: string
  children: ReactNode
}

/**
 * One panel of the Overview page, headed like a tile on the dashboard.
 *
 * The header is the panel's only control. Section bodies are readouts, and
 * anything you want to change you do in the owning tile, which the header
 * opens: one rule for the whole page rather than a judgement call per
 * section. `requestMaximize` from inside a maximized tile is an established
 * path (`tiles/backups/index.tsx` reaches the scheduler this way): Dashboard's
 * request effect closes what is open, queues the id and opens it once the close
 * animation lands, and handles a tile that is not on the canvas at all.
 *
 * Each body gets its own `ErrorBoundary`. This page mounts independent
 * tile-domain subtrees side by side; `TileWrapper`'s boundary around the whole
 * tile would keep a throwing section from reaching the app, but it would blank
 * the others with it, and one readout going dark should not cost the rest.
 */
export function Section({ tileId, label, meta, className = '', children }: Props) {
  const requestMaximize = useUiStore((s) => s.requestMaximize)

  return (
    <Panel className={className}>
      <div
        className="flex h-9 shrink-0 cursor-pointer items-center gap-2 px-3"
        onClick={() => requestMaximize(tileId, null)}
      >
        <h2 className="m-0 shrink-0 text-base font-semibold">
          <button
            type="button"
            className="cursor-pointer bg-transparent p-0 font-semibold text-inherit"
            onClick={(e) => {
              e.stopPropagation()
              requestMaximize(tileId, null)
            }}
          >
            {label}
          </button>
        </h2>
        {meta !== undefined && (
          <span className="text-text-muted ml-auto min-w-0 overflow-hidden whitespace-nowrap">
            {meta}
          </span>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 px-3 pt-1 pb-3">
        <ErrorBoundary
          fallback={
            <div className="text-danger flex flex-1 items-center justify-center">Unavailable</div>
          }
        >
          {children}
        </ErrorBoundary>
      </div>
    </Panel>
  )
}

/**
 * The line a section shows instead of its content when there is nothing to
 * report, so "no backups yet" and "no players online" are never a blank block
 * and always look alike.
 */
export function SectionEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="text-text-muted flex min-h-0 flex-1 items-center justify-center text-center">
      {children}
    </div>
  )
}
