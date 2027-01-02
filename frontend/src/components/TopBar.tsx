import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Quit,
  WindowIsMaximised,
  WindowMinimise,
  WindowToggleMaximise,
} from '../../wailsjs/runtime/runtime'
import { GetServerSummary } from '../../wailsjs/go/main/App'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useServerStore } from '../stores/useServerStore'
import { useLayoutStore, isBuiltInLayout } from '../stores/useLayoutStore'
import { useUiStore } from '../stores/useUiStore'
import { useHoverDelay } from '../hooks/useHoverDelay'
import { useIsPhone } from '../hooks/useIsPhone'
import { switchServer } from '../lib/switchServer'
import { isRemoteBrowser, readOr } from '../lib/ipc'
import { showToast } from '../lib/toast'
import { ChevronDown, ChevronLeft, Copy, Menu, Minus, Plus, Square, X } from '../lib/icons'
import { tileLabel } from '../tiles/labels'
import type { ServerConfig, ServerSummary } from '../types'
import { useLifecycle } from './commands/useLifecycle'
import { LifecycleConfirmDialog } from './commands/CommandDialogs'
import { NEW_SERVER } from './ServerManager'
import { ServerTooltip } from './ServerTooltip'
import { ActiveProcesses } from './ActiveProcesses'
import { Button } from './ui/Button'
import { ContextMenu } from './ui/ContextMenu'
import { FadeText } from './ui/FadeText'
import { Icon } from './ui/Icon'

// Remote mode only. A dynamic import, so the desktop's entry chunk does not
// carry lib/remoteRuntime (`pnpm check-bundle`).
const RemoteSession = lazy(() =>
  import('./RemoteChrome').then((m) => ({ default: m.RemoteSession })),
)

const SUMMARY_TTL_MS = 5000

/**
 * The bar across the top of the window, in place of the system title bar
 * (`Frameless: true` in main.go): the menu button, one tab per server, the
 * actions of whatever the window is showing, and the window controls.
 *
 * It is 46px tall, the height of a window control. The runtime arms a 6px
 * resize border along the top of the webview and checks it before anything
 * else, so a control that starts at the very top gives its first 6px to the
 * window edge; every control here is full height for that reason.
 */
export function TopBar() {
  const [maximized, setMaximized] = useState(false)

  // No Wails event reports a change of window state, so the DOM's own resize
  // event stands in. Trailing-debounced: dragging a window edge fires it
  // continuously and each sync is an IPC round trip.
  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const sync = () => {
      readOr(() => WindowIsMaximised(), false).then((v) => {
        if (live) setMaximized(v)
      })
    }
    const onResize = () => {
      clearTimeout(timer)
      timer = setTimeout(sync, 120)
    }
    sync()
    window.addEventListener('resize', onResize)
    return () => {
      live = false
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  const toggleMaximize = useCallback(() => {
    // Flip the glyph now rather than waiting on the debounced round trip.
    setMaximized((v) => !v)
    windowCommand(WindowToggleMaximise)
  }, [])

  const drawerOpen = useUiStore((s) => s.drawerOpen)
  const setDrawerOpen = useUiStore((s) => s.setDrawerOpen)
  // The window buttons do nothing in a browser tab, so a tab has none.
  const remote = isRemoteBrowser()
  const isPhone = useIsPhone()

  if (isPhone) return <PhoneBar />

  return (
    <header className="titlebar-drag z-modal relative flex h-[46px] shrink-0 items-stretch">
      <button
        type="button"
        aria-label="Menu"
        aria-expanded={drawerOpen}
        onClick={() => setDrawerOpen(!drawerOpen)}
        className="titlebar-no-drag text-text-secondary hover:text-text-primary duration-fast mr-2 flex cursor-pointer items-center bg-transparent pr-3 pl-4 transition-colors"
      >
        <Icon icon={Menu} strokePx={1.25} />
      </button>
      <span className="phone:hidden mr-6 flex items-center text-sm font-semibold">Konnekt</span>
      <ServerTabs />
      {/* The empty stretch drags the window, and a double-click on it
          maximizes: no runtime gives a frameless window that for free. */}
      <div onDoubleClick={toggleMaximize} className="min-w-4 flex-1" />
      <div className="titlebar-no-drag flex items-center gap-1.5">
        <ActiveProcesses />
        <BarActions />
        {remote && (
          <Suspense fallback={null}>
            <RemoteSession />
          </Suspense>
        )}
      </div>
      {remote ? (
        <span className="w-1.5" />
      ) : (
        <>
          <span aria-hidden className="border-l-hairline border-border-hover my-3 ml-4 w-0" />
          <div className="titlebar-no-drag flex items-stretch">
            <WindowControl label="Minimize window" onClick={() => windowCommand(WindowMinimise)}>
              <Icon icon={Minus} size="sm" strokePx={1.25} />
            </WindowControl>
            <WindowControl
              label={maximized ? 'Restore window' : 'Maximize window'}
              onClick={toggleMaximize}
            >
              <Icon icon={maximized ? Copy : Square} size="xs" strokePx={1.25} />
            </WindowControl>
            {/* Quit, not a window close: Wails routes it through OnBeforeClose,
                which stops the scheduler and every running server (app.go). */}
            <WindowControl label="Close window" danger onClick={() => windowCommand(Quit)}>
              <Icon icon={X} size="sm" strokePx={1.25} />
            </WindowControl>
          </div>
        </>
      )}
    </header>
  )
}

/**
 * The bar on a phone, where the menu is the home screen. At home it holds the
 * server picker and the server's power; on a page, Back and the page's title.
 */
function PhoneBar() {
  const maximizedTileId = useUiStore((s) => s.maximizedTileId)
  const innerLabel = useUiStore((s) => s.innerPage?.label)
  const settingsOpen = useUiStore((s) => s.settingsOpen)
  const managerOpen = useUiStore((s) => s.serverManagerOpen)
  const managerSelection = useUiStore((s) => s.serverManagerSelection)
  const activeId = useServerConfigStore((s) => s.activeId)
  const loader = useServerConfigStore((s) => s.configs.find((c) => c.id === s.activeId)?.loader)
  const editedName = useServerConfigStore(
    (s) => s.configs.find((c) => c.id === managerSelection)?.name,
  )

  const title = managerOpen
    ? managerSelection === NEW_SERVER
      ? 'Add server'
      : (editedName ?? 'Server')
    : settingsOpen
      ? 'Settings'
      : maximizedTileId
        ? (innerLabel ?? tileLabel(maximizedTileId, loader))
        : null

  if (title === null) {
    return (
      <header className="z-modal relative flex h-[46px] shrink-0 items-center gap-1.5 pr-1.5">
        <ServerPicker />
        <div className="min-w-4 flex-1" />
        {activeId && <PowerActions key={activeId} serverId={activeId} />}
      </header>
    )
  }

  const back = () => {
    const ui = useUiStore.getState()
    if (managerOpen) ui.closeServerManager()
    else if (settingsOpen) ui.closeSettings()
    else ui.requestCloseMaximize()
  }
  return (
    <header className="z-modal relative flex h-[46px] shrink-0 items-stretch">
      <button
        type="button"
        aria-label="Back"
        onClick={back}
        className="text-text-secondary hover:text-text-primary duration-fast flex cursor-pointer items-center bg-transparent pr-2 pl-3 transition-colors"
      >
        <Icon icon={ChevronLeft} strokePx={1.5} />
      </button>
      <h1 className="m-0 flex min-w-0 flex-1 items-center pr-3 text-sm font-semibold">
        <FadeText>{title}</FadeText>
      </h1>
    </header>
  )
}

/** The selected server's name; a tap lists the others, and adding one. */
function ServerPicker() {
  const configs = useServerConfigStore((s) => s.configs)
  const activeId = useServerConfigStore((s) => s.activeId)
  const loadConfigs = useServerConfigStore((s) => s.loadConfigs)
  const running = useServerStore((s) => s.status.running)
  const runningById = useServerStore((s) => s.runningById)
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)
  const name = configs.find((c) => c.id === activeId)?.name ?? 'No server'

  useEffect(() => {
    loadConfigs().catch(console.error)
  }, [loadConfigs])

  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menuAt !== null}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setMenuAt({ x: r.left + 8, y: r.bottom })
        }}
        className="flex h-full min-w-0 cursor-pointer items-center gap-2 bg-transparent pr-2 pl-4 text-sm font-semibold"
      >
        <RunningMark running={running} />
        <span className="min-w-0">
          <FadeText>{name}</FadeText>
        </span>
        <Icon icon={ChevronDown} size="sm" strokePx={1.5} className="text-text-muted shrink-0" />
      </button>
      {menuAt && (
        <ContextMenu
          at={menuAt}
          label="Servers"
          onClose={() => setMenuAt(null)}
          items={[
            ...configs.map((cfg) => ({
              id: cfg.id,
              label: cfg.name,
              hint: runningById[cfg.id] ? 'Running' : undefined,
              checked: cfg.id === activeId,
              onSelect: () => switchServer(cfg.id),
            })),
            {
              id: 'add',
              label: 'Add server',
              onSelect: () => useUiStore.getState().openServerManager(NEW_SERVER),
            },
          ]}
        />
      )}
    </>
  )
}

function WindowControl({
  label,
  danger,
  onClick,
  children,
}: {
  label: string
  danger?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`text-text-secondary duration-fast flex w-[46px] cursor-pointer items-center justify-center bg-transparent transition-colors ${
        danger ? 'hover:bg-danger/10 hover:text-danger' : 'hover:bg-hover hover:text-text-primary'
      }`}
    >
      {children}
    </button>
  )
}

const TAB =
  'duration-fast flex shrink-0 cursor-pointer items-center border-b-2 bg-transparent px-4 transition-colors'
const TAB_ON = 'border-accent text-text-primary font-semibold'
const TAB_OFF = 'text-text-muted hover:text-text-secondary border-transparent'

/**
 * One tab per server, then "+". Settings are app-wide, so no server tab is
 * selected while they are open; adding a server selects the "+".
 */
function ServerTabs() {
  const configs = useServerConfigStore((s) => s.configs)
  const activeId = useServerConfigStore((s) => s.activeId)
  const loadConfigs = useServerConfigStore((s) => s.loadConfigs)
  const settingsOpen = useUiStore((s) => s.settingsOpen)
  const managerOpen = useUiStore((s) => s.serverManagerOpen)
  const managerSelection = useUiStore((s) => s.serverManagerSelection)
  const openServerManager = useUiStore((s) => s.openServerManager)
  const adding = managerOpen && managerSelection === NEW_SERVER
  // The tab that reads as selected: the server being edited, else the active one.
  const shown = managerOpen ? (adding ? '' : managerSelection) : settingsOpen ? '' : activeId

  useEffect(() => {
    loadConfigs().catch(console.error)
  }, [loadConfigs])

  return (
    <div
      role="tablist"
      aria-label="Servers"
      className="titlebar-no-drag flex min-w-0 [scrollbar-width:none] items-stretch overflow-x-auto"
    >
      {configs.map((cfg) => (
        <ServerTab key={cfg.id} cfg={cfg} selected={cfg.id === shown} />
      ))}
      <button
        type="button"
        role="tab"
        aria-selected={adding}
        aria-label="Add server"
        onClick={() => openServerManager(NEW_SERVER)}
        className={`${TAB} ${adding ? TAB_ON : TAB_OFF}`}
      >
        <Icon icon={Plus} strokePx={1.25} />
      </button>
    </div>
  )
}

/** Running or stopped. Always drawn, so a start never moves the tabs after it. */
function RunningMark({ running }: { running: boolean }) {
  return (
    <span aria-hidden className={`size-1.5 shrink-0 ${running ? 'bg-accent' : 'bg-text-faint'}`} />
  )
}

function ServerTab({ cfg, selected }: { cfg: ServerConfig; selected: boolean }) {
  const running = useServerStore((s) => s.runningById[cfg.id] ?? false)
  const ref = useRef<HTMLButtonElement>(null)
  const [summary, setSummary] = useState<ServerSummary | null>(null)
  const [anchor, setAnchor] = useState({ top: 0, left: 0 })
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)
  const fetchedAt = useRef(0)

  const prime = useCallback(() => {
    const rect = ref.current?.getBoundingClientRect()
    if (rect) setAnchor({ top: rect.bottom, left: rect.left })
    if (Date.now() - fetchedAt.current < SUMMARY_TTL_MS) return
    readOr(() => GetServerSummary(cfg.id), null).then((s) => {
      if (!s) return
      fetchedAt.current = Date.now()
      setSummary(s)
    })
  }, [cfg.id])
  const { hovered, onMouseEnter, onMouseLeave } = useHoverDelay(1000, prime)

  const select = () => {
    const ui = useUiStore.getState()
    ui.closeSettings()
    ui.closeServerManager()
    switchServer(cfg.id)
  }

  return (
    <>
      <button
        ref={ref}
        type="button"
        role="tab"
        aria-selected={selected}
        onClick={select}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onContextMenu={(e) => {
          e.preventDefault()
          setMenuAt({ x: e.clientX, y: e.clientY })
        }}
        className={`${TAB} gap-2 ${selected ? TAB_ON : TAB_OFF}`}
      >
        <RunningMark running={running} />
        {/* The name is laid out at its selected weight whether or not it is
            selected, so choosing a tab never moves the tabs after it. */}
        <span className="grid">
          <span aria-hidden className="invisible col-start-1 row-start-1 font-semibold">
            {cfg.name}
          </span>
          <span className="col-start-1 row-start-1">{cfg.name}</span>
        </span>
        {running && <span className="sr-only">, running</span>}
      </button>
      {hovered && !menuAt && <ServerTooltip summary={summary} anchor={anchor} />}
      {menuAt && (
        <ContextMenu
          at={menuAt}
          label={cfg.name}
          onClose={() => setMenuAt(null)}
          items={[
            {
              id: 'edit',
              label: 'Edit server',
              onSelect: () => useUiStore.getState().openServerManager(cfg.id),
            },
            {
              id: 'disconnect',
              label: 'Disconnect',
              onSelect: () => useUiStore.getState().setPendingDisconnect(cfg.id),
            },
          ]}
        />
      )}
    </>
  )
}

/**
 * The bar's right-hand actions belong to what the window is showing: closing
 * a page, finishing a layout edit, or, on the dashboard, the server's power.
 */
function BarActions() {
  const managerOpen = useUiStore((s) => s.serverManagerOpen)
  const managerSelection = useUiStore((s) => s.serverManagerSelection)
  const settingsOpen = useUiStore((s) => s.settingsOpen)
  const layoutEditing = useUiStore((s) => s.layoutEditing)
  const maximizedTileId = useUiStore((s) => s.maximizedTileId)
  const innerLabel = useUiStore((s) => s.innerPage?.label)
  const activeId = useServerConfigStore((s) => s.activeId)
  const loader = useServerConfigStore((s) => s.configs.find((c) => c.id === s.activeId)?.loader)

  if (managerOpen) {
    // Adding a server has no other page to go back to in the bar: its own
    // Cancel closes it.
    if (managerSelection === NEW_SERVER) return null
    return <Button onClick={() => useUiStore.getState().closeServerManager()}>Close</Button>
  }
  if (settingsOpen) {
    return <Button onClick={() => useUiStore.getState().closeSettings()}>Close Settings</Button>
  }
  if (maximizedTileId) {
    return (
      <Button onClick={() => useUiStore.getState().requestCloseMaximize()}>
        Close {innerLabel ?? tileLabel(maximizedTileId, loader)}
      </Button>
    )
  }
  if (layoutEditing) return <LayoutEditActions />
  if (!activeId) return null
  return <PowerActions key={activeId} serverId={activeId} />
}

function LayoutEditActions() {
  const name = useLayoutStore((s) => s.activePresetName)
  const done = () => {
    useLayoutStore
      .getState()
      .savePreset(name)
      .catch(() => {})
    useUiStore.getState().setLayoutEditing(false)
  }
  const remove = () => {
    useUiStore.getState().setLayoutEditing(false)
    useLayoutStore
      .getState()
      .deletePreset(name)
      .catch(() => {})
  }
  return (
    <>
      <span className="text-text-secondary phone:hidden mr-2 whitespace-nowrap">
        Editing layout: {name}
      </span>
      {!isBuiltInLayout(name) && <Button onClick={remove}>Delete</Button>}
      <Button onClick={() => useLayoutStore.getState().resetPreset(name)}>Reset</Button>
      <Button variant="accent" onClick={done}>
        Done
      </Button>
    </>
  )
}

/** Start while the server is off; Stop and Restart while it runs. */
function PowerActions({ serverId }: { serverId: string }) {
  const running = useServerStore((s) => s.status.running)
  const state = useServerStore((s) => s.status.state)
  const { busy, error, confirmAction, setConfirmAction, request, runConfirmed } =
    useLifecycle(serverId)

  useEffect(() => {
    if (error) showToast({ category: 'errors', tone: 'error', title: 'Server', text: error })
  }, [error])

  // A stop that hangs is the one case for killing the process.
  const stopping = state === 'stopping'
  return (
    <>
      {running || stopping ? (
        <>
          <Button
            onClick={() => request(stopping ? 'force-stop' : 'stop')}
            disabled={busy !== null && !stopping}
          >
            {stopping ? 'Force stop' : 'Stop'}
          </Button>
          <Button onClick={() => request('restart')} disabled={busy !== null || stopping}>
            Restart
          </Button>
        </>
      ) : (
        <Button onClick={() => request('start')} disabled={busy !== null}>
          Start
        </Button>
      )}
      <LifecycleConfirmDialog
        action={confirmAction}
        busy={busy !== null}
        onCancel={() => setConfirmAction(null)}
        onConfirm={runConfirmed}
      />
    </>
  )
}

/**
 * Run one of the window commands, tolerating there being no window.
 *
 * The generated runtime bindings dereference `window.runtime`, so with no
 * Wails process behind the page every one of these throws synchronously. They
 * hold no state to revert and a browser tab has no window to minimise.
 */
function windowCommand(run: () => void) {
  try {
    run()
  } catch {
    /* no Wails runtime: see above */
  }
}
