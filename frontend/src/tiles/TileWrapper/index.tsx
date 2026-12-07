import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { Button } from '../../components/ui/Button'
import { ContextMenu } from '../../components/ui/ContextMenu'
import { FadeText } from '../../components/ui/FadeText'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import { GripVertical, X } from '../../lib/icons'
import { tileShape, type TileShape } from '../../lib/tileShape'
import { TileShapeContext } from './useTileShape'

const MetaSlot = createContext<HTMLElement | null>(null)

/**
 * The one line a tile's face puts at the right of its header: "5 of 20",
 * "Running, 3 h 12 min", "Next 24 h". Rendered by the face, shown in the
 * header, so the header needs to know nothing about any tile.
 */
export function TileMeta({ children }: { children: ReactNode }) {
  const slot = useContext(MetaSlot)
  return slot ? createPortal(<FadeText>{children}</FadeText>, slot) : null
}

interface TilePanelProps {
  id: string
  label: string
  children: ReactNode
  /** Layout editing: the grip, the remove button and the resize mark show. */
  editing: boolean
  /** Adding a server: the tile is its block alone, with no title and no face. */
  blank: boolean
  /** An open page is over the dashboard: the tile goes blank and back without a fade. */
  covered: boolean
  /** The tile is being carried to another place: it is opaque and casts the overlay shadow. */
  lifted: boolean
  onOpen: (id: string) => void
  onRemove: (id: string) => void
  onEditLayout: () => void
  onMoveStart: (id: string, e: React.MouseEvent) => void
  onResizeStart: (id: string, e: React.MouseEvent) => void
}

/**
 * A tile on the dashboard: a square, borderless panel with a 36px header and
 * the tile's face under it (docs/design/app/Main.dc.html). Clicking the header
 * opens the tile full size. While the layout is being edited the header is a
 * drag handle instead, and the panel gains a hairline frame, a remove button
 * and a resize mark (Layout-Edit.dc.html).
 *
 * The panel is two layers: its block, which is the colour and the frame, and
 * its face over that, which is everything else. `hooks/useGridMotion` sizes
 * the block and uncovers the face when the tile changes size, so the face is
 * laid out once and never stretched.
 */
export function TilePanel({
  id,
  label,
  children,
  editing: editRequested,
  blank,
  covered,
  lifted,
  onOpen,
  onRemove,
  onEditLayout,
  onMoveStart,
  onResizeStart,
}: TilePanelProps) {
  const editing = editRequested && !blank
  // Faded rather than unmounted, so the faces keep their data and come back
  // as they were when the dialog closes. Under a page there is no fade: the
  // page fading out over tiles that fade too would show them half way.
  const fade = `${covered ? '' : 'duration-fast transition-opacity'} ${
    blank ? 'opacity-0' : 'opacity-100'
  }`
  const [attempt, setAttempt] = useState(0)
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  // The face is picked by the tile's own size, measured before the first
  // paint so no face is drawn and then swapped.
  const panel = useRef<HTMLDivElement>(null)
  const [shape, setShape] = useState<TileShape | null>(null)
  useLayoutEffect(() => {
    const el = panel.current
    if (!el) return
    const measure = () => setShape(tileShape(el.clientWidth, el.clientHeight))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // Flushed, so a tile resized by a layout switch draws its new face in the
    // same frame rather than the old face once at the new size.
    const observer = new ResizeObserver(() => flushSync(measure))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="relative h-full min-h-0 min-w-0">
      <div
        data-tile-block
        className={`duration-panel absolute top-0 left-0 size-full transition-shadow ${
          lifted
            ? 'bg-surface-solid ring-hairline-raised'
            : `bg-surface in-data-gliding:bg-surface-solid ${editing ? 'ring-hairline' : ''}`
        }`}
      />
      <div
        ref={panel}
        data-tile-face
        inert={blank}
        className="relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden"
      >
        <div
          className={`flex h-9 shrink-0 items-center gap-2 px-3 select-none ${fade} ${
            editing ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
          }`}
          onClick={editing ? undefined : () => onOpen(id)}
          onMouseDown={editing ? (e) => onMoveStart(id, e) : undefined}
          onContextMenu={(e) => {
            e.preventDefault()
            setMenuAt({ x: e.clientX, y: e.clientY })
          }}
        >
          {editing && <Icon icon={GripVertical} size="sm" className="text-text-muted" />}
          <h2 className="m-0 shrink-0 text-base font-semibold">
            {editing ? (
              label
            ) : (
              // The header's click is the pointer's; this is the keyboard's.
              <button
                type="button"
                className="cursor-pointer bg-transparent p-0 font-semibold text-inherit"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpen(id)
                }}
              >
                {label}
              </button>
            )}
          </h2>
          <span ref={setSlot} className="text-text-muted ml-auto min-w-0" />
          {editing && (
            <IconButton
              className="-mr-1.5"
              onClick={() => onRemove(id)}
              onMouseDown={(e) => e.stopPropagation()}
              label={`Remove ${label}`}
            >
              <Icon icon={X} size="sm" />
            </IconButton>
          )}
        </div>
        <div
          className={`flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 pt-1 pb-3 ${fade}`}
        >
          <ErrorBoundary
            key={attempt}
            fallback={(error) => (
              <TileFallback error={error} onRetry={() => setAttempt((n) => n + 1)} />
            )}
          >
            <MetaSlot.Provider value={slot}>
              {shape && (
                <TileShapeContext.Provider value={shape}>{children}</TileShapeContext.Provider>
              )}
            </MetaSlot.Provider>
          </ErrorBoundary>
        </div>
        {editing && (
          <div
            role="separator"
            aria-label={`Resize ${label}`}
            onMouseDown={(e) => onResizeStart(id, e)}
            className="absolute right-0 bottom-0 flex size-5 cursor-se-resize items-end justify-end p-[5px]"
          >
            <span className="border-text-muted size-[9px] border-r-2 border-b-2" />
          </div>
        )}
        {menuAt && (
          <ContextMenu
            at={menuAt}
            label={label}
            onClose={() => setMenuAt(null)}
            items={[
              { id: 'open', label: 'Open', onSelect: () => onOpen(id) },
              ...(editing ? [] : [{ id: 'edit', label: 'Edit layout', onSelect: onEditLayout }]),
              { id: 'remove', label: 'Remove', onSelect: () => onRemove(id) },
            ]}
          />
        )}
      </div>
    </div>
  )
}

/** What a tile shows in place of its face or page when rendering it threw. */
export function TileFallback({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-4 text-center">
      <div className="text-danger">This tile could not be shown</div>
      <div className="text-text-muted max-w-full font-mono text-xs break-all">{error.message}</div>
      <Button onClick={onRetry}>Retry</Button>
    </div>
  )
}
