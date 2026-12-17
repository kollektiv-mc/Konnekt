import { useMemo } from 'react'
import type { ReactNode } from 'react'
import { Figure } from '../../components/ui/Figure'
import { useServerStore } from '../../stores/useServerStore'
import { buildMetrics } from '../performance/metrics'
import type { Metric } from '../performance/metrics'
import { LegendKey, Plot } from '../performance/Sparkline'
import { tpsColor } from '../performance/helpers'
import { usePerformanceHistory } from '../performance/usePerformanceHistory'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import { Facts } from './Facts'
import { serverPhase } from './status'

const MB_PER_GB = 1024
// Where the memory bar turns from neutral to warning, the Performance
// tile's "High".
const MEMORY_HIGH = 80

function MemoryBar({ label, ramPct, detail }: { label: string; ramPct: number; detail: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between gap-3">
        <span className="text-text-muted">{label}</span>
        <span>{detail}</span>
      </div>
      <div className="bg-active-surface h-1">
        <div
          className={`h-1 ${ramPct >= MEMORY_HIGH ? 'bg-warning' : 'bg-text-secondary'}`}
          // eslint-disable-next-line no-restricted-syntax -- width is a computed percentage, not visible to Tailwind's static scanner
          style={{ width: `${Math.min(ramPct, 100)}%` }}
        />
      </div>
    </div>
  )
}

/** The chart's name, then TPS and CPU on one plot. */
function PerformanceBlock({
  metrics,
  empty,
  legend,
}: {
  metrics: Metric[]
  empty: boolean
  legend: boolean
}) {
  const [tps, cpu] = metrics
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="text-text-secondary flex justify-between gap-4 whitespace-nowrap">
        {legend ? (
          <span className="flex gap-4">
            <LegendKey tone="bg-accent">TPS</LegendKey>
            <LegendKey tone="bg-text-muted">CPU</LegendKey>
          </span>
        ) : (
          <span className="text-text-muted">Performance</span>
        )}
        <span className={tps.assessment.tone}>{tps.assessment.word}</span>
      </div>
      <Plot metrics={[cpu, tps]} empty={empty} />
    </div>
  )
}

/**
 * The Overview tile's face, drawn per shape (docs/design/app/tile-sizes): the
 * server's figures and memory on a card, with the chart and a fact list as the
 * tile grows. Everything but the fact list reads `useServerStore` and the
 * stats history; the facts are mounted only on the shapes that show them, so an
 * Overview on a strip or a card asks other tiles' domains for nothing.
 */
export function Vitals({ serverId }: { serverId: string }) {
  const shape = useTileShape()
  const status = useServerStore((s) => s.status)
  const reachable = useServerStore((s) => s.reachable)
  const history = usePerformanceHistory(serverId)

  const phase = serverPhase(reachable, status)
  const latest = history[history.length - 1]
  const metrics = useMemo(
    () =>
      buildMetrics({
        samples: history,
        latest,
        running: status.running,
        reachable,
        maxPlayers: status.maxPlayers,
      }),
    [history, latest, status.running, status.maxPlayers, reachable],
  )
  const [tps, cpu, memory] = metrics
  const empty = history.length <= 1

  const totalGB = latest ? latest.ramTotalMB / MB_PER_GB : 0
  const known = memory.short !== '—'
  const ramPct = known && latest ? (latest.ramUsedMB / latest.ramTotalMB) * 100 : 0
  const players = <Figure label="Players" value={String(status.players)} />
  const tpsFigure = (
    <Figure
      label="TPS"
      value={tps.short}
      valueClass={known && latest ? tpsColor(latest.tps) : undefined}
    />
  )
  const cpuFigure = <Figure label="CPU" value={cpu.short} />
  const bar = <MemoryBar label="Memory" ramPct={ramPct} detail={memory.figure} />

  let body: ReactNode
  if (shape === 'strip') {
    body = (
      <div className="grid min-h-0 flex-1 auto-rows-[0] grid-cols-[repeat(auto-fit,minmax(96px,1fr))] grid-rows-1 content-start gap-3 overflow-hidden pt-2">
        {[
          players,
          tpsFigure,
          cpuFigure,
          <Figure key="memory" label="Memory" value={memory.short} />,
        ].map((figure, i) => (
          <div key={i} className="fade-end min-w-0 overflow-hidden">
            {figure}
          </div>
        ))}
      </div>
    )
  } else if (shape === 'wide') {
    body = (
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-10 pt-2">
        <div className="flex min-h-0 min-w-0 flex-col gap-5">
          <div className="grid grid-cols-4 gap-3">
            {players}
            {tpsFigure}
            {cpuFigure}
            <Figure
              label={known ? `Memory of ${totalGB.toFixed(1)}` : 'Memory'}
              value={memory.short}
            />
          </div>
          <PerformanceBlock metrics={metrics} empty={empty} legend />
        </div>
        <Facts serverId={serverId} wide />
      </div>
    )
  } else {
    // Column is the card's figures stacked; tall adds the chart and the facts.
    const figures = (
      <div className={`grid gap-3 ${shape === 'column' ? 'grid-cols-1' : 'grid-cols-3'}`}>
        {players}
        {tpsFigure}
        {cpuFigure}
      </div>
    )
    body =
      shape === 'tall' ? (
        <div className="flex min-h-0 flex-1 flex-col gap-6 pt-2">
          {figures}
          {bar}
          <PerformanceBlock metrics={metrics} empty={empty} legend={false} />
          <Facts serverId={serverId} wide={false} />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col justify-between gap-5 overflow-hidden pt-2">
          {figures}
          {bar}
        </div>
      )
  }

  return (
    <>
      <TileMeta>
        <span className={phase.tone}>{phase.line}</span>
      </TileMeta>
      {body}
    </>
  )
}
