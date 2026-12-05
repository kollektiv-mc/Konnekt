import type { ReactNode } from 'react'
import type { Metric } from './metrics'

const WIDTH = 300
const HEIGHT = 100
// Keeps a line at the top or bottom of its domain from being clipped by half
// its stroke.
const INSET = 2

type Series = Metric['chart']

/** The runs of consecutive samples, so a missing value breaks the line. */
function runs(series: Series): string[] {
  const { data, domain, step } = series
  const [min, max] = domain
  const x = (i: number) => (data.length > 1 ? (i / (data.length - 1)) * WIDTH : 0)
  const y = (v: number) =>
    INSET + (1 - (Math.min(Math.max(v, min), max) - min) / (max - min)) * (HEIGHT - 2 * INSET)

  const out: string[] = []
  let current: string[] = []
  data.forEach((d, i) => {
    if (d.value === null) {
      if (current.length > 0) out.push(current.join(' '))
      current = []
      return
    }
    // A count that jumps when someone joins draws a step, not a ramp that
    // implies half a player.
    const prev = data[i - 1]
    if (step && prev && prev.value !== null)
      current.push(`${x(i).toFixed(1)},${y(prev.value).toFixed(1)}`)
    current.push(`${x(i).toFixed(1)},${y(d.value).toFixed(1)}`)
  })
  if (current.length > 0) out.push(current.join(' '))
  return out
}

/**
 * A dashboard face's chart: plain SVG, no axes and no readout. The faces carry
 * no hover, so this needs neither recharts nor a lazy chunk. Later series draw
 * over earlier ones.
 */
export function Sparkline({ series }: { series: Series[] }) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className="min-h-0 w-full flex-1"
    >
      {series.map((s, si) =>
        runs(s).map((points, ri) => (
          <polyline
            // The drawing is a pure function of its props, so positions are stable keys.
            key={`${si}-${ri}`}
            points={points}
            fill="none"
            stroke={s.stroke}
            strokeWidth={1.5}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        )),
      )}
    </svg>
  )
}

/** A face's chart, or the line saying there is nothing to draw yet. */
export function Plot({ metrics, empty }: { metrics: Metric[]; empty: boolean }) {
  if (empty) {
    return (
      <div className="text-text-muted flex min-h-0 flex-1 items-center justify-center">
        No data yet
      </div>
    )
  }
  return <Sparkline series={metrics.map((m) => m.chart)} />
}

/** A legend entry: a short swatch in the line's colour, then its name. */
export function LegendKey({ tone, children }: { tone: string; children: ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      <span className={`mr-1.5 inline-block h-0.5 w-2.5 align-middle ${tone}`} />
      {children}
    </span>
  )
}

/** A chart's heading: its name and latest figure, and its assessment word. */
export function MetricHead({ metric }: { metric: Metric }) {
  return (
    <div className="flex justify-between gap-2 whitespace-nowrap">
      <span className="text-text-secondary">
        {metric.title} {metric.short}
      </span>
      <span className={metric.assessment.tone}>{metric.assessment.word}</span>
    </div>
  )
}
