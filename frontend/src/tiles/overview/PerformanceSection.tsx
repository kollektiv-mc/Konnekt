import { lazy, Suspense, useMemo } from 'react'
import { useServerStore } from '../../stores/useServerStore'
import { buildMetrics } from '../performance/metrics'
import { MetricHead } from '../performance/Sparkline'
import { usePerformanceHistory } from '../performance/usePerformanceHistory'
import { Section, SectionEmpty } from './Section'

// Same specifier the Performance page uses, so both resolve to the one
// recharts chunk `lib/prefetch.ts` warms (`pnpm check-prefetch`).
const MetricChart = lazy(() =>
  import('../performance/charts').then((m) => ({ default: m.MetricChart })),
)

/**
 * TPS, CPU, memory and players over the last hour, one plot each so no two
 * series share a scale. Values, times and the readout show on the hovered plot
 * only, as on the Performance page.
 */
export function PerformanceSection({
  serverId,
  className,
}: {
  serverId: string
  className?: string
}) {
  const history = usePerformanceHistory(serverId)
  const running = useServerStore((s) => s.status.running)
  const maxPlayers = useServerStore((s) => s.status.maxPlayers)
  const reachable = useServerStore((s) => s.reachable)

  const latest = history[history.length - 1]
  const metrics = useMemo(
    () => buildMetrics({ samples: history, latest, running, reachable, maxPlayers }),
    [history, latest, running, reachable, maxPlayers],
  )
  const from = history[0]?.timestamp ?? 0
  const to = latest?.timestamp ?? 0

  return (
    <Section tileId="performance" label="Performance" meta="Last hour" className={className}>
      {history.length > 1 ? (
        <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-6">
          {metrics.map((m) => (
            <div key={m.key} className="flex min-h-0 min-w-0 flex-col gap-1.5">
              <MetricHead metric={m} />
              <div className="min-h-0 flex-1">
                <Suspense fallback={null}>
                  <MetricChart from={from} to={to} {...m.chart} />
                </Suspense>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <SectionEmpty>Waiting for data</SectionEmpty>
      )}
    </Section>
  )
}
