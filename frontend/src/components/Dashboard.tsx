import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useGridMotion } from '../hooks/useGridMotion'
import { useLayoutStore } from '../stores/useLayoutStore'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useUiStore } from '../stores/useUiStore'
import { TILE_REGISTRY } from '../tiles/registry'
import { tileLabel } from '../tiles/labels'
import { TileFallback, TilePanel } from '../tiles/TileWrapper'
import { ErrorBoundary } from './ErrorBoundary'
import { NEW_SERVER } from './ServerManager'
import { PageLayer } from './ui/PageLayer'
import { pageMs } from '../hooks/usePageFade'
import { DURATION_MS } from '../styles/tokens'
import {
  GRID_COLS,
  GRID_GAP,
  GRID_ROWS,
  cellAt,
  itemAt,
  moveItem,
  placeItem,
  resizeItem,
  sameLayout,
  type GridItem,
} from '../lib/grid'

/**
 * A tile or a tool carried across the dashboard passes over tiles it is not
 * headed for. Other tiles make room only once the pointer has rested, within
 * `REST_PX`, for this long; letting go sooner still takes the place.
 */
const DWELL_MS = DURATION_MS.fast
const REST_PX = 4

/** A draft that is the layout as it was is no draft: letting go there saves nothing. */
const draftOf = (next: GridItem[] | null, base: readonly GridItem[]) =>
  next && !sameLayout(next, base) ? next : null

type Gesture =
  | { kind: 'move'; id: string; dx: number; dy: number; grabX: number; grabY: number }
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
 *
 * The draft is drawn as it changes, and `useGridMotion` glides every tile it
 * moves or resizes to its new place. A tile being moved is carried under the
 * pointer over the slot it would land in. A resize is drawn at once; a move
 * or a tool from the menu that makes other tiles give way is drawn where the
 * pointer rests (`DWELL_MS`).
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
  const [movingId, setMovingId] = useState<string | null>(null)
  // The tile that was let go, until it has landed: it stays raised on the way.
  const [landingId, setLandingId] = useState<string | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const draftRef = useRef<GridItem[] | null>(null)
  // The draft the pointer is resting on, until it has rested long enough to be drawn.
  const resting = useRef<{
    next: GridItem[]
    x: number
    y: number
    timer: ReturnType<typeof setTimeout>
  } | null>(null)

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

  // Before paint, so the top bar never reads "Close …" over a page already
  // going: it and a phone's home screen come back as the page starts to leave.
  useLayoutEffect(() => {
    setMaximizedTileId(closing ? null : maximizedId)
    return () => setMaximizedTileId(null)
  }, [maximizedId, closing, setMaximizedTileId])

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
    const timer = setTimeout(() => setLeavingId(null), pageMs())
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
    }, pageMs())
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

  const onMoveStart = useCallback((id: string, e: React.MouseEvent) => {
    if (e.button !== 0) return
    const el = (e.currentTarget as HTMLElement).closest('[data-tile-id]')
    const r = el?.getBoundingClientRect()
    if (!r) return
    e.preventDefault()
    const dx = e.clientX - r.left
    const dy = e.clientY - r.top
    gesture.current = {
      kind: 'move',
      id,
      dx,
      dy,
      grabX: r.width ? dx / r.width : 0,
      grabY: r.height ? dy / r.height : 0,
    }
  }, [])

  const onResizeStart = useCallback((id: string, e: React.MouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    gesture.current = { kind: 'resize', id }
  }, [])

  const layout = draft ?? currentLayout
  const placingId = draggingTileId
  const dragTo = useGridMotion(
    gridRef,
    layout,
    editing || placingId !== null || movingId !== null,
    movingId,
  )

  useEffect(() => {
    const unrest = () => {
      if (resting.current) clearTimeout(resting.current.timer)
      resting.current = null
    }
    const onMove = (e: MouseEvent) => {
      const dragged = useUiStore.getState().draggingTileId
      const g: Gesture | null = gesture.current ?? (dragged ? { kind: 'place', id: dragged } : null)
      if (!g) return
      const box = gridBox()
      if (!box) return
      const base = useLayoutStore.getState().currentLayout
      // Only a draft that differs is drawn: a pointer move inside the same
      // cell must not render every face again.
      const show = (next: GridItem[] | null) => {
        const shown = draftOf(next, base)
        if (sameLayout(shown ?? base, draftRef.current ?? base)) return
        draftRef.current = shown
        setDraft(shown)
      }
      // A draft that moves no other tile is drawn at once. One that does
      // waits for the pointer to rest, so tiles that are only passed stay put.
      const offer = (next: GridItem[] | null) => {
        const calm = (next ?? []).every((l) => {
          const was = base.find((b) => b.i === l.i)
          return l.i === g.id || (was && sameLayout([l], [was]))
        })
        if (!next || calm) {
          unrest()
          show(next)
          return
        }
        const waiting = resting.current
        const still =
          waiting &&
          sameLayout(waiting.next, next) &&
          Math.hypot(e.clientX - waiting.x, e.clientY - waiting.y) <= REST_PX
        if (still) return
        unrest()
        if (sameLayout(next, draftRef.current ?? base)) return
        const timer = setTimeout(() => {
          resting.current = null
          show(next)
        }, DWELL_MS)
        resting.current = { next, x: e.clientX, y: e.clientY, timer }
      }
      const cell = cellAt(box, e.clientX, e.clientY)
      if (g.kind === 'place') {
        setPointer({ x: e.clientX, y: e.clientY })
        offer(cell ? placeItem(base, g.id, cell.x, cell.y) : null)
        return
      }
      const self = base.find((l) => l.i === g.id)
      if (!self) return
      const colStep = box.width / GRID_COLS
      const rowStep = box.height / GRID_ROWS
      if (g.kind === 'move') {
        dragTo({ id: g.id, clientX: e.clientX, clientY: e.clientY, grabX: g.grabX, grabY: g.grabY })
        setMovingId(g.id)
        const x = Math.round((e.clientX - g.dx - box.left) / colStep)
        const y = Math.round((e.clientY - g.dy - box.top) / rowStep)
        // The tile under the pointer is read from the layout the gesture
        // began with: on screen the tiles are already gliding out of the way.
        const over = cell ? itemAt(base, cell.x, cell.y)?.i : undefined
        const next = moveItem(base, g.id, x, y, over)
        if (next) offer(next)
        // Back over its own place with nowhere to go: the layout as it was.
        else if (over === g.id) offer(null)
        // Anywhere else that cannot take it, what is drawn stays.
        else unrest()
        return
      }
      const w = Math.round((e.clientX - box.left) / colStep) - self.x
      const h = Math.round((e.clientY - box.top) / rowStep) - self.y
      const next = resizeItem(base, g.id, w, h)
      if (next) show(next)
    }
    const onUp = () => {
      const ui = useUiStore.getState()
      const placing = ui.draggingTileId
      if (!gesture.current && !placing) return
      gesture.current = null
      if (placing) ui.setDraggingTileId(null)
      const waiting = resting.current
      unrest()
      const next = waiting
        ? draftOf(waiting.next, useLayoutStore.getState().currentLayout)
        : draftRef.current
      draftRef.current = null
      setDraft(null)
      setPointer(null)
      setMovingId((id) => {
        if (id) setLandingId(id)
        return null
      })
      if (next) updateLayout(next)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      unrest()
    }
  }, [updateLayout, dragTo])

  useEffect(() => {
    if (!landingId) return
    const timer = setTimeout(() => setLandingId(null), DURATION_MS.panel)
    return () => clearTimeout(timer)
  }, [landingId])

  const removeTile = useCallback(
    (id: string) => updateLayout(useLayoutStore.getState().currentLayout.filter((l) => l.i !== id)),
    [updateLayout],
  )
  const editLayout = useCallback(() => useUiStore.getState().setLayoutEditing(true), [])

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
    const timer = setTimeout(() => setHeld(false), pageMs())
    return () => clearTimeout(timer)
  }, [adding, held, maximizedId])
  const blank = adding || held
  const slot = movingId ? layout.find((l) => l.i === movingId) : undefined

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* A phone never draws the grid: there the menu is the home screen. */}
      <div
        ref={gridRef}
        inert={maximized !== undefined}
        // While a tile is carried the pointer belongs to the gesture: a row
        // it passes over must not light up, on that tile or under it.
        className={`phone:hidden grid h-full grid-cols-12 grid-rows-12 gap-1.5 px-1.5 pb-1.5 ${
          movingId ? 'cursor-grabbing *:pointer-events-none' : ''
        }`}
      >
        {/* Where the tile being carried lands if it is let go now. */}
        {slot && (
          <div
            key="slot"
            data-grid-item="slot"
            className="relative"
            // eslint-disable-next-line no-restricted-syntax -- grid lines come from the layout
            style={gridArea(slot)}
          >
            <SlotLayers />
          </div>
        )}
        {tiles.map(({ cell, tile }) => {
          const Face = tile.component
          const lifted = cell.i === movingId || cell.i === landingId
          // The tool being carried in from the menu has no face yet: its slot
          // shows where it will land. It is the same element the tile is then
          // drawn in, so a drop made while the slot glides carries on from there.
          const placing = cell.i === placingId
          return (
            <div
              key={cell.i}
              data-tile-id={placing ? undefined : cell.i}
              data-grid-item={cell.i}
              className={`relative min-h-0 min-w-0 data-gliding:z-1 ${lifted ? 'z-10!' : ''}`}
              // eslint-disable-next-line no-restricted-syntax -- grid lines come from the layout
              style={gridArea(cell)}
            >
              {placing ? (
                <SlotLayers label={tileLabel(tile.id, loader)} />
              ) : (
                <TilePanel
                  id={tile.id}
                  label={tileLabel(tile.id, loader)}
                  editing={editing}
                  blank={blank}
                  covered={maximized !== undefined}
                  lifted={lifted}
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
              )}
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
 * An empty place on the grid: where the tile being carried, or the tool being
 * brought in from the menu, lands. It has a tile's two layers, so it glides
 * and changes size the way a tile does, and it is opaque for the tiles it
 * passes on the way.
 */
function SlotLayers({ label }: { label?: string }) {
  return (
    <>
      <div data-tile-block className="bg-canvas absolute top-0 left-0 size-full">
        <div className="bg-hover ring-hairline size-full" />
      </div>
      <div
        data-tile-face
        className="text-text-secondary relative flex h-full items-center justify-center"
      >
        {label}
      </div>
    </>
  )
}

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
