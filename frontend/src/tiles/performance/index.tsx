import { useState, useMemo, lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import type { TileProps } from '../../types'
import { usePerformanceHistory } from './usePerformanceHistory'
import type { StatsSnapshot } from './usePerformanceHistory'
import { lowestTpsDip } from './helpers'
import { fmtClock } from '../../lib/format'
import { buildMetrics } from './metrics'
import type { Metric } from './metrics'
import { PerformanceSummary } from './PerformanceSummary'
import { HistoryTable } from './HistoryTable'
import { Digits } from '../../components/ui/Digits'
import { Panel } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { useServerStore } from '../../stores/useServerStore'

// recharts is heavy (~250KB gzip) and only needed once a chart actually
// renders, so the page's chart and the Overview page's are one lazy chunk.
// Both spell the specifier relative to their own directory so they resolve to
// the one chunk `lib/prefetch.ts` warms (`pnpm check-prefetch`). The faces draw
// plain SVG and never load it.
const MetricChart = lazy(() => import('./charts').then((m) => ({ default: m.MetricChart })))

const RANGE_MINUTES = { '5m': 5, '15m': 15, '1h': 60 } as const
type Range = keyof typeof RANGE_MINUTES
const RANGE_OPTIONS = (Object.keys(RANGE_MINUTES) as Range[]).map((r) => ({
  value: r,
  label: r,
}))

type View = 'charts' | 'table'
const VIEW_OPTIONS: { value: View; label: string }[] = [
  { value: 'charts', label: 'Charts' },
  { value: 'table', label: 'Table' },
]

function MetricPanel({ metric, from, to }: { metric: Metric; from: number; to: number }) {
  return (
    <Panel className="gap-2 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="m-0 text-sm font-semibold">{metric.title}</h2>
        <span className={metric.assessment.tone}>{metric.assessment.word}</span>
      </div>
      <span className="text-2xl font-semibold tracking-[-0.02em]">
        <Digits text={metric.figure} />
      </span>
      <div className="min-h-0 flex-1">
        {/* Mounted on an empty series too, so the grid draws and the first
            render does not wait on the history IPC (#285); the notice in the
            top row says why. */}
        <Suspense fallback={null}>
          <MetricChart from={from} to={to} {...metric.chart} />
        </Suspense>
      </div>
    </Panel>
  )
}

function PerformancePage({ history }: { history: StatsSnapshot[] }) {
  const [range, setRange] = useState<Range>('1h')
  const [view, setView] = useState<View>('charts')
  const running = useServerStore((s) => s.status.running)
  const maxPlayers = useServerStore((s) => s.status.maxPlayers)
  const reachable = useServerStore((s) => s.reachable)

  // The right edge of the time window: the newest sample, or the clock when
  // there is nothing to anchor to. Memoized on `history` so the clock is read
  // only when the history changes, never per render. Read per render, an empty
  // history made the window edge a fresh value every time, and an effect keyed
  // on it scheduled the next render — a loop that ran for as long as the tile
  // was open on a server with no samples (#209). The invariant: a render must
  // not be able to change its own dependency.
  const anchor = useMemo(
    () => (history.length > 0 ? history[history.length - 1].timestamp : Date.now()),
    [history],
  )
  const cutoff = anchor - RANGE_MINUTES[range] * 60 * 1000
  const filtered = useMemo(() => history.filter((s) => s.timestamp >= cutoff), [history, cutoff])
  const latest = history[history.length - 1]
  const metrics = useMemo(
    () => buildMetrics({ samples: filtered, latest, running, reachable, maxPlayers }),
    [filtered, latest, running, reachable, maxPlayers],
  )

  const chartEmpty = filtered.length <= 1
  const dip = useMemo(() => lowestTpsDip(filtered), [filtered])

  let notice: ReactNode = null
  if (history.length === 0) {
    notice = <span className="text-text-muted">Start the server to record data</span>
  } else if (chartEmpty) {
    notice = <span className="text-text-muted">No data in this range</span>
  } else if (dip) {
    notice = (
      <span className="text-warning">
        TPS dropped to {dip.tps.toFixed(1)} at {fmtClock(dip.ts)}
      </span>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5">
      <Panel className="shrink-0 flex-row items-center gap-3 px-5 py-[7px]">
        <h1 className="m-0 text-sm font-semibold">Performance</h1>
        <Segmented label="Range" options={RANGE_OPTIONS} value={range} onChange={setRange} />
        <Segmented label="View" options={VIEW_OPTIONS} value={view} onChange={setView} />
        <span className="ml-auto whitespace-nowrap">{notice}</span>
      </Panel>

      {view === 'table' ? (
        <HistoryTable samples={filtered} />
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-1.5">
          {metrics.map((m) => (
            <MetricPanel key={m.key} metric={m} from={cutoff} to={anchor} />
          ))}
        </div>
      )}
    </div>
  )
}

export function PerformanceTile({ serverId, maximized }: TileProps) {
  const history = usePerformanceHistory(serverId)
  return maximized ? (
    <PerformancePage history={history} />
  ) : (
    <PerformanceSummary history={history} />
  )
}
