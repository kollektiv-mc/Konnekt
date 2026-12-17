import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { StatsSnapshot } from './usePerformanceHistory'
import { buildMetrics } from './metrics'
import type { Metric } from './metrics'
import { LegendKey, MetricHead, Plot } from './Sparkline'
import { Figure } from '../../components/ui/Figure'
import { useElementSize } from '../../hooks/useElementSize'
import { useServerStore } from '../../stores/useServerStore'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'

// A Wide face this tall has the room for its four charts two by two.
const TWO_BY_TWO_FROM = 360

/** One series: its heading and its line. */
function ChartBlock({ metric, empty }: { metric: Metric; empty: boolean }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
      <MetricHead metric={metric} />
      <Plot metrics={[metric]} empty={empty} />
    </div>
  )
}

/**
 * The Performance tile's face, drawn per shape (docs/design/app/tile-sizes):
 * figures with a word on a strip, TPS and CPU on one chart on a card, and the
 * four charts stacked, in a row, or two by two as the room allows.
 *
 * Presentational: it takes the history rather than fetching it, so the tile
 * root supplies it.
 */
export function PerformanceSummary({ history }: { history: StatsSnapshot[] }) {
  const shape = useTileShape()
  const [measure, size] = useElementSize()
  const running = useServerStore((s) => s.status.running)
  const maxPlayers = useServerStore((s) => s.status.maxPlayers)
  const reachable = useServerStore((s) => s.reachable)

  const latest = history[history.length - 1]
  const metrics = useMemo(
    () => buildMetrics({ samples: history, latest, running, reachable, maxPlayers }),
    [history, latest, running, reachable, maxPlayers],
  )
  const [tps, cpu] = metrics
  const empty = history.length <= 1

  let body: ReactNode
  if (shape === 'strip') {
    body = (
      <div className="grid min-h-0 flex-1 auto-rows-[0] grid-cols-[repeat(auto-fit,minmax(120px,1fr))] grid-rows-1 content-start gap-3 overflow-hidden pt-2">
        {metrics.map((m) => (
          <div key={m.key} className="fade-end min-w-0 overflow-hidden">
            <Figure
              label={m.assessment.word ? `${m.title}, ${m.assessment.word}` : m.title}
              value={m.short}
            />
          </div>
        ))}
      </div>
    )
  } else if (shape === 'card') {
    body = (
      <>
        <div className="text-text-secondary flex gap-4 whitespace-nowrap">
          <LegendKey tone="bg-accent">
            {tps.title} {tps.short}
          </LegendKey>
          <LegendKey tone="bg-text-muted">
            {cpu.title} {cpu.short}
          </LegendKey>
          <span className={`ml-auto ${tps.assessment.tone}`}>{tps.assessment.word}</span>
        </div>
        <Plot metrics={[cpu, tps]} empty={empty} />
      </>
    )
  } else {
    const twoByTwo = shape === 'wide' && size !== null && size.height >= TWO_BY_TWO_FROM
    const layout =
      shape !== 'wide'
        ? 'flex-col gap-5'
        : twoByTwo
          ? 'grid grid-cols-2 grid-rows-2 gap-x-6 gap-y-5'
          : 'flex-row gap-6'
    body = (
      <div ref={measure} className={`flex min-h-0 flex-1 ${layout}`}>
        {metrics.map((m) => (
          <ChartBlock key={m.key} metric={m} empty={empty} />
        ))}
      </div>
    )
  }

  return (
    <>
      <TileMeta>{shape === 'strip' ? 'Now' : '1 h'}</TileMeta>
      {body}
    </>
  )
}
