import { useEffect, useLayoutEffect, useRef, useCallback, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { SendCommand } from '../../../wailsjs/go/main/App'
import { useConsoleStore } from '../../stores/useConsoleStore'
import { useSettingsStore } from '../../stores/useSettingsStore'
import { useServerStore } from '../../stores/useServerStore'
import { errMsg } from '../../lib/ipc'
import { Segmented } from '../../components/ui/Segmented'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import { Button } from '../../components/ui/Button'
import { Page, Panel } from '../../components/ui/Panel'
import { TextInput } from '../../components/ui/TextInput'
import { PanelRightClose, PanelRightOpen } from '../../lib/icons'
import { CommandChips, CommandRail } from './CommandRail'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import type { TileProps } from '../../types'
import type { LogLine, ManagerOutcome } from '../../stores/useConsoleStore'

// Server output only. Konnekt's own narration (#113) does not take a level
// class at all: it renders as its own muted line below.
const LEVEL_CLASS: Record<Exclude<LogLine['level'], 'manager'>, string> = {
  success: 'text-text-primary',
  warn: 'text-warning',
  error: 'text-danger',
  dim: 'text-text-primary',
}

// Konnekt's narration reads apart from server output by being muted, which is
// what lets it drop the "[Konnekt] " tag it used to carry. How the work went is
// said to assistive tech, and a failure turns the line red: the status colour
// sits on the line that carries the status.
const OUTCOME_STYLE: Record<ManagerOutcome, { text: string; label: string }> = {
  progress: { text: 'text-text-muted', label: 'Konnekt, in progress' },
  ok: { text: 'text-text-muted', label: 'Konnekt, finished' },
  failed: { text: 'text-danger', label: 'Konnekt, failed' },
}

function ManagerLine({
  line,
  query,
  showTimestamp,
  rowClass,
}: {
  line: LogLine
  query: string
  showTimestamp: boolean
  rowClass: string
}) {
  const style = OUTCOME_STYLE[line.outcome ?? 'progress']
  return (
    <div className={rowClass}>
      {showTimestamp && <span className="text-text-faint shrink-0">{line.timestamp}</span>}
      <span className={style.text}>
        <span className="sr-only">{style.label}: </span>
        {highlightQuery(line.text, query)}
      </span>
    </div>
  )
}

type LevelFilter = 'all' | 'warn' | 'error'

const LEVEL_FILTER_OPTIONS: { value: LevelFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'warn', label: 'Warn' },
  { value: 'error', label: 'Error' },
]

function highlightQuery(text: string, query: string) {
  if (!query) return <span>{text}</span>
  const idx = text.toLowerCase().indexOf(query.toLowerCase())
  if (idx === -1) return <span>{text}</span>
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-accent text-canvas">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  )
}

function LogRow({
  line,
  query,
  showTimestamps,
  oneLine = false,
}: {
  line: LogLine
  query: string
  showTimestamps: boolean
  /** A face line never wraps: it fades out at the end instead. */
  oneLine?: boolean
}) {
  const rowClass = oneLine
    ? 'fade-end flex shrink-0 gap-2 overflow-hidden whitespace-nowrap'
    : 'flex gap-2'
  if (line.level === 'manager') {
    return (
      <ManagerLine line={line} query={query} showTimestamp={showTimestamps} rowClass={rowClass} />
    )
  }
  return (
    <div className={rowClass}>
      {showTimestamps && <span className="text-text-faint shrink-0">{line.timestamp}</span>}
      <span className={LEVEL_CLASS[line.level]}>{highlightQuery(line.text, query)}</span>
    </div>
  )
}

/** The command line under the log, on the page and on the face. */
function CommandField({
  value,
  onChange,
  enabled,
  className = '',
}: {
  value: string
  onChange: (value: string) => void
  enabled: boolean
  className?: string
}) {
  return (
    <TextInput
      mono
      label="Server command"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={!enabled}
      placeholder={enabled ? 'Command' : 'Server offline'}
      className={`bg-surface! w-full ${className}`}
    />
  )
}

export function ConsoleTile({ serverId, maximized }: TileProps) {
  return maximized ? <ConsolePage serverId={serverId} /> : <ConsoleFace serverId={serverId} />
}

function ConsolePage({ serverId }: { serverId: string }) {
  const lines = useConsoleStore((s) => s.lines)
  const clear = useConsoleStore((s) => s.clear)
  const showTimestamps = useSettingsStore((s) => s.settings.consoleTimestamps)
  const quickCommandsCollapsed = useSettingsStore((s) => s.settings.consoleQuickCommandsCollapsed)
  const updateSettings = useSettingsStore((s) => s.update)
  const [input, setInput] = useState('')
  const [autoScroll, setAutoScrollState] = useState(true)
  const [query, setQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState<LevelFilter>('all')
  const [sendError, setSendError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  // The tail state is mirrored into a ref written at call time, not synced in
  // an effect: a ResizeObserver callback can fire between React's commit and
  // the effect that would have updated it, so an effect-synced ref is read
  // stale exactly when the observer needs it.
  const autoScrollRef = useRef(true)
  const setAutoScroll = useCallback((v: boolean) => {
    autoScrollRef.current = v
    setAutoScrollState(v)
  }, [])
  const running = useServerStore((s) => s.status.running)
  const reachable = useServerStore((s) => s.reachable)
  // A stopped server and an unreachable backend both mean "this console cannot
  // take a command", but they are different sentences to put on screen.
  const acceptsCommands = reachable && running

  const filtered = useMemo(() => {
    let result = lines
    if (levelFilter !== 'all') result = result.filter((l) => l.level === levelFilter)
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      result = result.filter((l) => l.text.toLowerCase().includes(q))
    }
    return result
  }, [lines, levelFilter, query])

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [filtered, autoScroll])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    setAutoScroll(atBottom)
  }, [setAutoScroll])

  // Re-pin the tail whenever the pane's geometry changes, which the effect
  // above cannot do: its deps are the lines and the tail state, and a reflow
  // is neither.
  //
  // Log rows wrap — each is a plain `flex gap-2` with no `whitespace-nowrap` —
  // so anything that changes the pane's width changes how many rows the
  // content occupies, and with it `scrollHeight`. Collapsing the quick
  // commands rail hands this column the rail's width; resizing the tile on the
  // canvas or the window does the same thing more slowly. The browser keeps
  // `scrollTop` across that reflow, so a pane that was following the tail
  // lands short of it, and `handleScroll` then re-derives the tail state from
  // wherever it ended up. That is how following a live log got dropped with
  // nothing on screen to say so, and why the jump-to-bottom button below was
  // needed several times a session.
  //
  // A callback ref rather than an effect with a dependency array: the pane is
  // a different element when the commands panel is shown or hidden, so an
  // effect keyed on anything but the element itself could observe a detached
  // node. Guarded for jsdom, which has no ResizeObserver. Writing `scrollTop`
  // cannot resize the observed element, so there is no observer loop.
  const observerRef = useRef<ResizeObserver | null>(null)
  const attachPane = useCallback((el: HTMLDivElement | null) => {
    observerRef.current?.disconnect()
    observerRef.current = null
    scrollRef.current = el
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (autoScrollRef.current) el.scrollTop = el.scrollHeight
    })
    observer.observe(el)
    observerRef.current = observer
  }, [])

  // A rejected command used to vanish into `.catch(console.error)`, so a typo'd
  // or unroutable command looked identical to one the server had accepted and
  // simply not replied to.
  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      if (!input.trim() || !acceptsCommands) return
      const command = input.trim()
      setSendError(null)
      SendCommand(serverId, command).catch((err: unknown) => {
        setSendError(errMsg(err))
        // Put the command back so it can be retried without retyping.
        setInput(command)
      })
      setInput('')
    },
    [input, serverId, acceptsCommands],
  )

  const filtering = levelFilter !== 'all' || query.trim() !== ''

  return (
    <Page>
      <Panel className="flex-1 p-3">
        <div className="flex items-center gap-2 pb-3 max-sm:flex-wrap">
          <TextInput
            label="Filter lines"
            placeholder="Filter"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-[304px] shrink max-sm:w-full"
          />
          <Segmented
            label="Lines"
            options={LEVEL_FILTER_OPTIONS}
            value={levelFilter}
            onChange={setLevelFilter}
          />
          {filtering && (
            <span className="text-text-muted whitespace-nowrap">
              {filtered.length} of {lines.length}
            </span>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {!autoScroll && (
              <Button
                variant="quiet"
                onClick={() => {
                  setAutoScroll(true)
                  if (scrollRef.current)
                    scrollRef.current.scrollTop = scrollRef.current.scrollHeight
                }}
              >
                Scroll to bottom
              </Button>
            )}
            <Button variant="quiet" onClick={clear}>
              Clear
            </Button>
            <IconButton
              className="max-sm:hidden"
              onClick={() =>
                updateSettings({ consoleQuickCommandsCollapsed: !quickCommandsCollapsed }).catch(
                  () => {},
                )
              }
              label={quickCommandsCollapsed ? 'Show quick commands' : 'Hide quick commands'}
            >
              <Icon icon={quickCommandsCollapsed ? PanelRightOpen : PanelRightClose} />
            </IconButton>
          </div>
        </div>

        <div
          ref={attachPane}
          onScroll={handleScroll}
          className="min-h-0 flex-1 overflow-y-auto px-2 select-text"
        >
          <div className="flex min-h-full flex-col justify-end gap-1 font-mono text-xs leading-[1.55]">
            {lines.length === 0 ? (
              // An empty console is empty when the server is stopped or quiet;
              // only an unreachable backend is a failure worth a sentence.
              !reachable && (
                <div className="text-text-muted font-sans text-base">
                  Server unreachable. No output.
                </div>
              )
            ) : filtered.length === 0 ? (
              <div className="text-text-muted font-sans text-base">No matching lines</div>
            ) : (
              filtered.map((line) => (
                <LogRow key={line.id} line={line} query={query} showTimestamps={showTimestamps} />
              ))
            )}
          </div>
        </div>

        {sendError && (
          <div role="alert" className="text-danger pt-2">
            Command failed: {sendError}
          </div>
        )}

        <CommandChips serverId={serverId} />
        <form onSubmit={handleSubmit} className="mt-3 max-sm:mt-1.5">
          <CommandField
            value={input}
            onChange={setInput}
            enabled={acceptsCommands}
            className="py-3"
          />
        </form>
      </Panel>
      {!quickCommandsCollapsed && <CommandRail serverId={serverId} />}
    </Page>
  )
}

/** Lines drawn before the pane is measured: more than any tile has room for. */
const FACE_LINES = 60
const LINE_GAP = 4

/** How many whole lines fit the pane, so the top line is never cut in half. */
function useLinesFit(hasLines: boolean) {
  const pane = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState(FACE_LINES)
  useLayoutEffect(() => {
    const el = pane.current
    if (!el) return
    const measure = () => {
      const line = el.firstElementChild?.getBoundingClientRect().height
      if (line) setFit(Math.max(1, Math.floor((el.clientHeight + LINE_GAP) / (line + LINE_GAP))))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // Flushed so the new size is drawn in the frame that resized the element.
    const observer = new ResizeObserver(() => flushSync(measure))
    observer.observe(el)
    return () => observer.disconnect()
    // Measured again once the first line is drawn: an empty pane has no line to size by.
  }, [hasLines])
  return [pane, fit] as const
}

/**
 * The console on the dashboard (docs/design/app/tile-sizes/Console.dc.html):
 * the newest lines from the bottom up, clipped at the top, and the command
 * input. Filtering and scrolling back are the page's.
 */
function ConsoleFace({ serverId }: { serverId: string }) {
  const lines = useConsoleStore((s) => s.lines)
  const settingsTimestamps = useSettingsStore((s) => s.settings.consoleTimestamps)
  const shape = useTileShape()
  const running = useServerStore((s) => s.status.running)
  const reachable = useServerStore((s) => s.reachable)
  const acceptsCommands = reachable && running
  const [input, setInput] = useState('')
  const [sendError, setSendError] = useState<string | null>(null)
  const showTimestamps = settingsTimestamps && shape !== 'column'
  const [pane, fit] = useLinesFit(lines.length > 0)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const command = input.trim()
    if (!command || !acceptsCommands) return
    setSendError(null)
    SendCommand(serverId, command).catch((err: unknown) => {
      setSendError(errMsg(err))
      setInput(command)
    })
    setInput('')
  }

  return (
    <>
      <TileMeta>All lines</TileMeta>
      <div
        ref={pane}
        className="flex min-h-0 flex-1 flex-col justify-end gap-1 overflow-hidden font-mono text-xs leading-[1.55]"
      >
        {lines.length === 0
          ? !reachable && (
              <div className="text-text-muted font-sans text-base">
                Server unreachable. No output.
              </div>
            )
          : lines
              .slice(-fit)
              .map((line) => (
                <LogRow
                  key={line.id}
                  line={line}
                  query=""
                  showTimestamps={showTimestamps}
                  oneLine
                />
              ))}
      </div>
      {sendError && (
        <div role="alert" className="text-danger shrink-0 truncate text-xs">
          Command failed: {sendError}
        </div>
      )}
      <form onSubmit={submit} className={`flex shrink-0 ${shape === 'strip' ? '' : 'mt-1'}`}>
        <CommandField value={input} onChange={setInput} enabled={acceptsCommands} />
      </form>
    </>
  )
}
