import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLayoutStore } from '../stores/useLayoutStore'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useUiStore } from '../stores/useUiStore'
import { TILE_REGISTRY } from '../tiles/registry'
import { tileLabel } from '../tiles/labels'
import { TileFallback, TilePanel } from '../tiles/TileWrapper'
import { ErrorBoundary } from './ErrorBoundary'
import { NEW_SERVER } from './ServerManager'
import { PageLayer } from './ui/PageLayer'
import { PAGE_MS } from '../hooks/usePageFade'
import {
  GRID_COLS,
  GRID_GAP,
  GRID_ROWS,
  cellAt,
  moveItem,
  placeItem,
  resizeItem,
  type GridItem,
} from '../lib/grid'

type Gesture =
  | { kind: 'move'; id: string; dx: number; dy: number }
  | { kind: 'resize'; id: string }
  | { kind: 'place'; id: string }

/**
 * The window under the top bar: the dashboard grid, and over it the page of
 * whichever tile is open.
 *
 * The grid is twelve by twelve and fills the window, so it never scrolls
 * (lib/grid.ts). Tiles are placed with CSS grid lines and stay where they are
 * put. Arranging happens in layout editing: a tile is dragged by its header
 * and trades places with the tile it is dropped on, and its corner resizes it,
 * trimming the neighbour it grows into. A tool dragged out of the menu lands
 * in open space or halves the tile it is dropped on.
 *
 * Every gesture is computed from the layout as it was when the gesture began,
 * and shown as a draft. Releasing commits the draft; a spot that cannot take
 * the tile leaves the layout as it was.
 */
export function Dashboard() {
  const currentLayout = useLayoutStore((s) => s.currentLayout)
  const updateLayout = useLayoutStore((s) => s.updateLayout)
  const loadPresets = useLayoutStore((s) => s.loadPresets)
  const serverId = useServerConfigStore((s) => s.activeId)
  const loader = useServerConfigStore((s) => s.configs.find((c) => c.id === s.activeId)?.loader)
  const editing = useUiStore((s) => s.layoutEditing)
  const draggingTileId = useUiStore((s) => s.draggingTileId)
  const maximizeRequest = useUiStore((s) => s.maximizeRequest)
  const clearMaximizeRequest = useUiStore((s) => s.clearMaximizeRequest)
  const closeRequest = useUiStore((s) => s.closeRequest)
  const setMaximizedTileId = useUiStore((s) => s.setMaximizedTileId)

  const gridRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<GridItem[] | null>(null)
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const draftRef = useRef<GridItem[] | null>(null)
  draftRef.current = draft

  useEffect(() => {
    loadPresets().catch(console.error)
  }, [loadPresets])

  // ── The open tile ────────────────────────────────────────────────────────
  const [maximizedId, setMaximizedId] = useState<string | null>(null)
  const [closing, setClosing] = useState(false)
  // The page a switch came from: it stays under the new one while that fades in.
  const [leavingId, setLeavingId] = useState<string | null>(null)
  const prevCloseReq = useRef(closeRequest)

  const closeMaximize = useCallback(() => {
    if (!heldByGuard()) setClosing(true)
  }, [])

  // The bar's close button and Escape step out of a page inside the page
  // first; a request for another tool closes the tile whatever it shows.
  const stepBack = useCallback(() => {
    const inner = useUiStore.getState().innerPage
    if (inner) inner.close()
    else closeMaximize()
  }, [closeMaximize])

  const openTile = useCallback((id: string) => {
    setClosing(false)
    setMaximizedId(id)
  }, [])

  useEffect(() => {
    setMaximizedTileId(maximizedId)
    return () => setMaximizedTileId(null)
  }, [maximizedId, setMaximizedTileId])

  // Requests from outside (the menu, a toast, a process in the top bar). The
  // open tile again stays; another tile's page fades in over this one.
  useEffect(() => {
    if (!maximizeRequest) return
    if (maximizedId && maximizeRequest.id === maximizedId) {
      if (closing) setClosing(false)
    } else if (maximizedId) {
      if (!heldByGuard()) {
        // The page being left may have a page of its own open in the bar.
        useUiStore.getState().setInnerPage(null)
        setLeavingId(maximizedId)
        openTile(maximizeRequest.id)
      }
    } else {
      openTile(maximizeRequest.id)
    }
    clearMaximizeRequest()
  }, [maximizeRequest, maximizedId, closing, openTile, clearMaximizeRequest])

  useEffect(() => {
    if (!leavingId) return
    const timer = setTimeout(() => setLeavingId(null), PAGE_MS)
    return () => clearTimeout(timer)
  }, [leavingId])

  useEffect(() => {
    if (closeRequest === prevCloseReq.current) return
    prevCloseReq.current = closeRequest
    if (maximizedId) stepBack()
  }, [closeRequest, maximizedId, stepBack])

  // The page stays mounted while it fades, then goes.
  useEffect(() => {
    if (!closing) return
    const timer = setTimeout(() => {
      setMaximizedId(null)
      setClosing(false)
    }, PAGE_MS)
    return () => clearTimeout(timer)
  }, [closing])

  useEffect(() => {
    if (!maximizedId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) stepBack()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [maximizedId, stepBack])

  // ── Arranging ────────────────────────────────────────────────────────────
  const gridBox = () => {
    const r = gridRef.current?.getBoundingClientRect()
    if (!r) return null
    // The cells start inside the grid's own edge padding.
    return {
      left: r.left + GRID_GAP,
      top: r.top,
      width: r.width - GRID_GAP * 2,
      height: r.height - GRID_GAP,
    }
  }

  const tileUnder = (x: number, y: number, except: string): string | undefined => {
    const el = document.elementFromPoint?.(x, y)?.closest('[data-tile-id]')
    const id = el?.getAttribute('data-tile-id') ?? undefined
    return id && id !== except ? id : undefined
  }

  const onMoveStart = useCallback((id: string, e: React.MouseEvent) => {
    if (e.button !== 0) return
    const el = (e.currentTarget as HTMLElement).closest('[data-tile-id]')
    const r = el?.getBoundingClientRect()
    if (!r) return
    e.preventDefault()
    gesture.current = { kind: 'move', id, dx: e.clientX - r.left, dy: e.clientY - r.top }
  }, [])

  const onResizeStart = useCallback((id: string, e: React.MouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    gesture.current = { kind: 'resize', id }
  }, [])

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const dragged = useUiStore.getState().draggingTileId
      const g: Gesture | null = gesture.current ?? (dragged ? { kind: 'place', id: dragged } : null)
      if (!g) return
      const box = gridBox()
      if (!box) return
      const base = useLayoutStore.getState().currentLayout
      setPointer({ x: e.clientX, y: e.clientY })
      if (g.kind === 'place') {
        const cell = cellAt(box, e.clientX, e.clientY)
        setDraft(cell ? placeItem(base, g.id, cell.x, cell.y) : null)
        return
      }
      const self = base.find((l) => l.i === g.id)
      if (!self) return
      const colStep = box.width / GRID_COLS
      const rowStep = box.height / GRID_ROWS
      if (g.kind === 'move') {
        const x = Math.round((e.clientX - g.dx - box.left) / colStep)
        const y = Math.round((e.clientY - g.dy - box.top) / rowStep)
        const next = moveItem(base, g.id, x, y, tileUnder(e.clientX, e.clientY, g.id))
        if (next) setDraft(next)
        return
      }
      const w = Math.round((e.clientX - box.left) / colStep) - self.x
      const h = Math.round((e.clientY - box.top) / rowStep) - self.y
      const next = resizeItem(base, g.id, w, h)
      if (next) setDraft(next)
    }
    const onUp = () => {
      const ui = useUiStore.getState()
      const placing = ui.draggingTileId
      if (!gesture.current && !placing) return
      gesture.current = null
      if (placing) ui.setDraggingTileId(null)
      const next = draftRef.current
      setDraft(null)
      setPointer(null)
      if (next) updateLayout(next)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [updateLayout])

  const removeTile = useCallback(
    (id: string) => updateLayout(useLayoutStore.getState().currentLayout.filter((l) => l.i !== id)),
    [updateLayout],
  )
  const editLayout = useCallback(() => useUiStore.getState().setLayoutEditing(true), [])

  const layout = draft ?? currentLayout
  const tiles = useMemo(
    () =>
      layout.flatMap((cell) => {
        const tile = TILE_REGISTRY.find((t) => t.id === cell.i)
        return tile ? [{ cell, tile }] : []
      }),
    [layout],
  )
  const maximized = maximizedId ? TILE_REGISTRY.find((t) => t.id === maximizedId) : undefined
  const leaving =
    leavingId && leavingId !== maximizedId
      ? TILE_REGISTRY.find((t) => t.id === leavingId)
      : undefined
  // Adding a server shows a blank slate under the dialog: every tile is its
  // block alone and an open page steps aside until the dialog closes.
  const adding = useUiStore((s) => s.serverManagerOpen && s.serverManagerSelection === NEW_SERVER)
  // With a page open the tiles stay blank until the page has faded back over
  // them, or the dashboard would show through it on the way.
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (adding) {
      setHeld(maximizedId !== null)
      return
    }
    if (!held) return
    const timer = setTimeout(() => setHeld(false), PAGE_MS)
    return () => clearTimeout(timer)
  }, [adding, held, maximizedId])
  const blank = adding || held
  const placingId = draggingTileId
  const moving = gesture.current?.kind === 'move' ? gesture.current.id : null

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* A phone never draws the grid: there the menu is the home screen. */}
      <div
        ref={gridRef}
        inert={maximized !== undefined}
        className="grid h-full grid-cols-12 grid-rows-12 gap-1.5 px-1.5 pb-1.5 max-sm:hidden"
      >
        {tiles.map(({ cell, tile }) => {
          const Face = tile.component
          // The tool being carried in from the menu has no face yet: its slot
          // shows where it will land.
          if (cell.i === placingId) {
            return (
              <div
                key={cell.i}
                className="bg-hover ring-hairline flex items-center justify-center"
                // eslint-disable-next-line no-restricted-syntax -- grid lines come from the layout
                style={gridArea(cell)}
              >
                <span className="text-text-secondary">{tileLabel(tile.id, loader)}</span>
              </div>
            )
          }
          return (
            <div
              key={cell.i}
              data-tile-id={cell.i}
              className={`min-h-0 min-w-0 ${moving === cell.i ? 'opacity-70' : ''}`}
              // eslint-disable-next-line no-restricted-syntax -- grid lines come from the layout
              style={gridArea(cell)}
            >
              <TilePanel
                id={tile.id}
                label={tileLabel(tile.id, loader)}
                editing={editing}
                blank={blank}
                covered={maximized !== undefined}
                onOpen={openTile}
                onRemove={removeTile}
                onEditLayout={editLayout}
                onMoveStart={onMoveStart}
                onResizeStart={onResizeStart}
              >
                {/* Keyed by server as well, so a switch remounts the face and
                    its hooks refetch for the new id (#234). */}
                <Face key={`${tile.id}:${serverId}`} serverId={serverId} />
              </TilePanel>
            </div>
          )
        })}
      </div>

      {placingId && pointer && (
        <div
          className="bg-overlay shadow-overlay z-popover pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 px-3 py-2"
          // eslint-disable-next-line no-restricted-syntax -- follows the pointer
          style={{ left: pointer.x, top: pointer.y }}
        >
          {tileLabel(placingId, loader)}
        </div>
      )}

      {/* The page being left first, so the new one fades in over it. */}
      {[leaving, maximized].map(
        (tile) =>
          tile && (
            <TilePage key={tile.id} closing={tile === maximized && (closing || adding)}>
              <tile.component key={`${tile.id}:${serverId}`} serverId={serverId} maximized />
            </TilePage>
          ),
      )}
    </div>
  )
}

/** Whether the open page holds a close or a switch: one with unsaved work may, and reissues the close later. */
function heldByGuard(): boolean {
  const guard = useUiStore.getState().closeGuard
  return !!guard && guard(() => useUiStore.getState().requestCloseMaximize())
}

const gridArea = (c: GridItem) => ({
  gridColumn: `${c.x + 1} / span ${c.w}`,
  gridRow: `${c.y + 1} / span ${c.h}`,
})

/**
 * An open tile: a page over the dashboard, edge to edge under the top bar,
 * made of the tile's own panels. It fades over the dashboard and back, with
 * nothing scaled or moved, so no edge is drawn half way through.
 */
function TilePage({ closing, children }: { closing: boolean; children: React.ReactNode }) {
  const [attempt, setAttempt] = useState(0)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <PageLayer shown={shown && !closing} layer="z-overlay">
      <ErrorBoundary
        key={attempt}
        fallback={(error) => (
          <TileFallback error={error} onRetry={() => setAttempt((n) => n + 1)} />
        )}
      >
        {children}
      </ErrorBoundary>
    </PageLayer>
  )
}
