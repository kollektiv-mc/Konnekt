import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { TileDefinition } from '../types'
import { isBuiltInLayout, useLayoutStore, usePlacedTileIds } from '../stores/useLayoutStore'
import { useRemoteStore } from '../stores/useRemoteStore'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useSettingsStore } from '../stores/useSettingsStore'
import { useUiStore } from '../stores/useUiStore'
import { TILE_REGISTRY } from '../tiles/registry'
import { tileLabel } from '../tiles/labels'
import { dropIndexAt } from '../lib/crateOrder'
import { isRemoteBrowser } from '../lib/ipc'
import { Check, Pencil, Plus } from '../lib/icons'
import { DURATION_MS } from '../styles/tokens'
import { StatusBand } from '../tiles/overview/StatusBand'
import { Icon } from './ui/Icon'
import { IconButton } from './ui/IconButton'

const DRAG_THRESHOLD = 5
const ALL_IDS: ReadonlySet<string> = new Set(TILE_REGISTRY.map((t) => t.id))

const ROW =
  'relative flex min-h-9 phone:min-h-11 w-full shrink-0 items-center gap-2 px-3 py-2 text-left text-text-primary duration-fast transition-colors'
const HEADING = 'text-text-secondary m-0 px-3 text-base font-semibold'

/**
 * The menu: a drawer over the tiles, opened from the button left of
 * "Konnekt". Tools first, then Layouts at the bottom, Remote access and
 * Settings (docs/design/app/Menu-Drawer.dc.html).
 *
 * Always mounted and `inert` while closed, so opening is a transition rather
 * than a mount: nothing is measured or fetched on the way in. It slides in
 * from the left edge and back out while the dimming fades. Closed, it is
 * hidden once the slide ends, so the panel parked off the edge throws no
 * shadow into the window.
 */
export function MenuDrawer({
  pinned = false,
  covered = false,
}: {
  pinned?: boolean
  /** Pinned, a page lies over it: it stays drawn under the page, out of reach. */
  covered?: boolean
}) {
  const open = useUiStore((s) => s.drawerOpen) || pinned
  const setDrawerOpen = useUiStore((s) => s.setDrawerOpen)
  const activeId = useServerConfigStore((s) => s.activeId)

  useEffect(() => {
    if (!open || pinned) return
    // Captured and stopped, so one Escape closes the menu and leaves the page
    // under it open.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, pinned, setDrawerOpen])

  return (
    <>
      {!pinned && (
        <div
          aria-hidden
          onClick={() => setDrawerOpen(false)}
          className={`bg-scrim duration-panel ease-standard z-modal absolute inset-0 transition-opacity ${
            open ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        />
      )}
      <nav
        aria-label="Menu"
        inert={!open || covered}
        className={`bg-overlay duration-panel ease-standard phone:w-full phone:px-0 absolute top-0 bottom-0 left-0 flex w-[280px] flex-col gap-0.5 overflow-y-auto px-2 py-3 transition-[translate,visibility] ${
          pinned ? 'z-0' : 'shadow-overlay z-modal'
        } ${open ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}
      >
        {/* Pinned, the menu is a phone's home screen: the server's state comes
            first, and there is no dashboard for a layout to arrange. */}
        {pinned && activeId && (
          <div className="phone:mx-0 -mx-2 -mt-3 mb-3 shrink-0">
            <StatusBand serverId={activeId} />
          </div>
        )}
        <h2 className={`${HEADING} pb-1.5`}>Tools</h2>
        <ToolList />
        {pinned ? <div className="mt-auto" /> : <LayoutList />}
        <div className="h-3.5 shrink-0" />
        <div className="border-t-hairline border-border-subtle flex shrink-0 flex-col gap-0.5 pt-3">
          {!isRemoteBrowser() && <RemoteRow />}
          <MenuButton onClick={() => useUiStore.getState().openSettings()}>Settings</MenuButton>
          {pinned && isRemoteBrowser() && <SignOutRow />}
        </div>
      </nav>
    </>
  )
}

function MenuButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${ROW} hover:bg-hover cursor-pointer bg-transparent`}
    >
      {children}
    </button>
  )
}

/** A phone's way out of a remote session; a wider window has it in the top bar. */
function SignOutRow() {
  const [leaving, setLeaving] = useState(false)
  return (
    <MenuButton
      onClick={() => {
        if (leaving) return
        setLeaving(true)
        // Dynamic, so the desktop's entry chunk does not carry the runtime.
        void import('../lib/remoteRuntime').then((m) => m.signOut())
      }}
    >
      Sign out
    </MenuButton>
  )
}

/** Remote access, with its state where the board shows "Off". */
function RemoteRow() {
  const running = useRemoteStore((s) => s.access.running)
  const clients = useRemoteStore((s) => s.access.clients)
  const isPublic = useRemoteStore((s) => s.access.tunnel?.status === 'running')
  const localClaude = useRemoteStore((s) => s.access.localMcp?.running ?? false)
  const waiting = useRemoteStore(
    (s) => (s.access.pendingDevices?.length ?? 0) + (s.access.approvals?.length ?? 0) > 0,
  )
  const state = waiting
    ? 'Waiting for you'
    : !running
      ? localClaude
        ? 'Claude'
        : 'Off'
      : clients > 0
        ? `${clients} ${clients === 1 ? 'browser' : 'browsers'}`
        : isPublic
          ? 'Public'
          : 'On'
  return (
    <MenuButton onClick={() => useUiStore.getState().openSettings('remote')}>
      <span>Remote access</span>
      <span className={`ml-auto ${waiting ? 'text-warning' : 'text-text-muted'}`}>{state}</span>
    </MenuButton>
  )
}

function LayoutList() {
  const presets = useLayoutStore((s) => s.presets)
  const active = useLayoutStore((s) => s.activePresetName)
  const error = useLayoutStore((s) => s.error)

  const show = (name: string) => {
    useLayoutStore.getState().loadPreset(name)
    const ui = useUiStore.getState()
    ui.requestCloseMaximize()
    ui.closeSettings()
    ui.closeServerManager()
  }
  const edit = (name: string) => {
    show(name)
    const ui = useUiStore.getState()
    ui.setLayoutEditing(true)
    ui.setDrawerOpen(false)
  }
  const add = () => {
    const taken = new Set(presets.map((p) => p.name))
    let n = 1
    while (taken.has(`Layout ${n}`)) n++
    useLayoutStore
      .getState()
      .savePreset(`Layout ${n}`)
      .then(() => edit(`Layout ${n}`))
      .catch(() => {})
  }

  return (
    <>
      {/* The buttons' icons end where a row's tick does: a 24px box around a
          14px icon, pulled 5px into the row's 12px inset. */}
      <div className="mt-auto flex shrink-0 items-center justify-between pt-4 pr-3 pb-1.5">
        <h2 className={HEADING}>Layouts</h2>
        <IconButton label="New layout" onClick={add} className="-my-1 -mr-1.25">
          <Icon icon={Plus} size="sm" />
        </IconButton>
      </div>
      {presets.map((p) => {
        const on = p.name === active
        return (
          <div key={p.name} className={`${ROW} group ${on ? 'bg-hover' : 'hover:bg-hover'}`}>
            <button
              type="button"
              aria-current={on}
              onClick={() => show(p.name)}
              className="fade-end min-w-0 flex-1 cursor-pointer overflow-hidden bg-transparent text-left whitespace-nowrap"
            >
              {p.name}
            </button>
            {/* Edit takes the tick's place while the row is hovered. */}
            <IconButton
              label={`Edit ${p.name}${isBuiltInLayout(p.name) ? '' : ', a layout of yours'}`}
              onClick={() => edit(p.name)}
              className="-my-0.5 -mr-1.25 hidden group-focus-within:flex group-hover:flex"
            >
              <Icon icon={Pencil} size="sm" />
            </IconButton>
            {on && (
              <Icon
                icon={Check}
                size="sm"
                strokePx={1.5}
                className="text-accent group-focus-within:hidden group-hover:hidden"
              />
            )}
          </div>
        )
      })}
      {error && (
        <div role="alert" className="text-danger px-3 py-1">
          {error}
        </div>
      )}
    </>
  )
}

interface Press {
  tile: TileDefinition
  startX: number
  startY: number
  dragging: boolean
  mode: 'reorder' | 'dashboard' | null
  index: number | null
}

/**
 * Every tool, in the order the user keeps them. A click opens the tool full
 * size. A drag inside the list reorders it; a drag out of the list closes the
 * menu and carries the tool to the dashboard (components/Dashboard.tsx takes
 * it from there). A short line on the right edge marks a tool that is not on
 * the dashboard; a placed one carries nothing.
 */
function ToolList() {
  const placed = usePlacedTileIds()
  const crateOrder = useSettingsStore((s) => s.settings.crateOrder)
  const loader = useServerConfigStore((s) => s.configs.find((c) => c.id === s.activeId)?.loader)
  const [drop, setDrop] = useState<{ id: string; index: number } | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const flipFrom = useRef<Map<string, number> | null>(null)
  const press = useRef<Press | null>(null)

  const order = useMemo(
    () => (crateOrder.length > 0 ? crateOrder : TILE_REGISTRY.map((t) => t.id)),
    [crateOrder],
  )
  const tiles = useMemo(
    () =>
      order
        .map((id) => TILE_REGISTRY.find((t) => t.id === id))
        .filter((t): t is TileDefinition => t !== undefined),
    [order],
  )

  // A reorder moves rows; each slides from where it was (FLIP).
  useLayoutEffect(() => {
    const from = flipFrom.current
    if (!from) return
    flipFrom.current = null
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    rowRefs.current.forEach((el, id) => {
      const was = from.get(id)
      if (was === undefined || typeof el.animate !== 'function') return
      const delta = was - el.getBoundingClientRect().top
      if (Math.abs(delta) < 1) return
      el.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], {
        duration: DURATION_MS.fast,
        easing: 'ease',
      })
    })
  }, [crateOrder])

  const insideList = (x: number, y: number) => {
    const r = listRef.current?.getBoundingClientRect()
    return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
  }

  const onMove = (e: MouseEvent) => {
    const p = press.current
    if (!p) return
    if (!p.dragging) {
      if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) <= DRAG_THRESHOLD) return
      p.dragging = true
    }
    const ui = useUiStore.getState()
    if (insideList(e.clientX, e.clientY)) {
      if (p.mode === 'dashboard') ui.setDraggingTileId(null)
      p.mode = 'reorder'
      const rows = order
        .filter((id) => id !== p.tile.id)
        .map((id) => {
          const r = rowRefs.current.get(id)?.getBoundingClientRect()
          return r ? { top: r.top, height: r.height } : null
        })
      const index = dropIndexAt(rows, e.clientY)
      p.index = index
      setDrop((d) => (d?.id === p.tile.id && d.index === index ? d : { id: p.tile.id, index }))
      return
    }
    if (p.mode !== 'dashboard') {
      p.mode = 'dashboard'
      p.index = null
      setDrop(null)
      // Dragging a tool out of the menu closes the menu, so the dashboard it
      // is headed for is in view.
      ui.requestCloseMaximize()
      ui.setDraggingTileId(p.tile.id)
      ui.setDrawerOpen(false)
    }
  }

  const onUp = () => {
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
    const p = press.current
    press.current = null
    setDrop(null)
    if (!p) return
    if (!p.dragging) {
      const ui = useUiStore.getState()
      ui.closeSettings()
      ui.closeServerManager()
      ui.requestMaximize(p.tile.id, null)
      ui.setDrawerOpen(false)
      return
    }
    if (p.mode !== 'reorder' || p.index === null) return
    if (p.index === order.indexOf(p.tile.id)) return
    flipFrom.current = new Map(
      [...rowRefs.current].map(([id, el]) => [id, el.getBoundingClientRect().top]),
    )
    useSettingsStore.getState().reorderCrate(p.tile.id, p.index, ALL_IDS)
  }

  const onMouseDown = (tile: TileDefinition, e: React.MouseEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    press.current = {
      tile,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      mode: null,
      index: null,
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  const marker = <div key="drop" className="bg-accent -my-px h-0.5 shrink-0" />
  const moving = drop !== null && drop.index !== order.indexOf(drop.id)
  const rows: ReactNode[] = []
  let slot = 0
  for (const tile of tiles) {
    const held = drop?.id === tile.id
    if (moving && !held && drop.index === slot) rows.push(marker)
    rows.push(
      <button
        key={tile.id}
        type="button"
        ref={(el) => {
          if (el) rowRefs.current.set(tile.id, el)
          else rowRefs.current.delete(tile.id)
        }}
        onMouseDown={(e) => onMouseDown(tile, e)}
        // The mouse path above owns pointer clicks; this is the keyboard's.
        onClick={(e) => {
          if (e.detail !== 0) return
          useUiStore.getState().requestMaximize(tile.id, null)
          useUiStore.getState().setDrawerOpen(false)
        }}
        className={`${ROW} cursor-grab bg-transparent ${drop ? '' : 'hover:bg-hover'} ${
          held ? 'opacity-40' : ''
        }`}
      >
        <span>{tileLabel(tile.id, loader)}</span>
        {!placed.includes(tile.id) && (
          <span
            aria-hidden
            data-testid="tool-unplaced"
            className="bg-border-hover absolute top-1/4 right-2 h-1/2 w-0.5 rounded-[1px]"
          />
        )}
      </button>,
    )
    if (!held) slot++
  }
  if (moving && drop.index >= slot) rows.push(marker)

  return (
    <div ref={listRef} className="flex flex-col gap-0.5">
      {rows}
    </div>
  )
}
