import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import type { ReactElement } from 'react'
import { fmtClock } from '../../lib/format'
import { Digits } from '../../components/ui/Digits'

// ─── page charts ─────────────────────────────────────────────────────────────

// The plot keeps one geometry whether or not the pointer is over it: the left
// gutter holds the value labels and the strip under it the times, both drawn
// only while the chart is hovered. Drawing the gutters on hover alone would
// shift the line under the pointer.
const Y_GUTTER = 28
const X_GUTTER = 24
const PLOT_MARGIN = { top: 6, right: 16, bottom: 0, left: 0 }
const TIME_TICKS = 4

// The labels fade with the wrapper's hover. The wrapper is the one `group/chart`
// element of a figure, so a figure of two plots reveals both at once.
const TICK_CLASS =
  'fill-text-muted opacity-0 transition-opacity duration-fast group-hover/chart:opacity-100'

interface TickProps {
  x?: number | string
  y?: number | string
  payload?: { value: number | string }
}

function yTick(format: (v: number) => string) {
  return function YTick({ y, payload }: TickProps) {
    return (
      <text x={0} y={Number(y)} dy={4} fontSize={11} textAnchor="start" className={TICK_CLASS}>
        {format(Number(payload?.value))}
      </text>
    )
  }
}

function XTick({ x, y, payload }: TickProps) {
  return (
    <text x={Number(x)} y={Number(y) + 12} fontSize={11} textAnchor="middle" className={TICK_CLASS}>
      {fmtClock(Number(payload?.value))}
    </text>
  )
}

/** Evenly spaced time ticks from the left edge to the right edge of the window. */
function timeTicks(from: number, to: number): number[] {
  return Array.from({ length: TIME_TICKS }, (_, i) => from + ((to - from) * i) / (TIME_TICKS - 1))
}

function Readout({ ts, values }: { ts: number; values: string[] }) {
  return (
    <div className="bg-hover flex gap-2 px-3 py-1.5 text-base whitespace-nowrap">
      <span className="text-text-secondary">{fmtClock(ts)}</span>
      {values.map((v) => (
        <span key={v} className="font-semibold">
          <Digits text={v} />
        </span>
      ))}
    </div>
  )
}

interface ReadoutProps {
  active?: boolean
  payload?: readonly { payload?: unknown }[]
}

/** A hover readout: the time, then one value per series, from the hovered row. */
function readout<T extends { ts: number }>(values: (row: T) => string[]) {
  return function ReadoutContent({ active, payload }: ReadoutProps): ReactElement | null {
    const row = payload?.[0]?.payload as T | undefined
    if (!active || !row) return null
    return <Readout ts={row.ts} values={values(row)} />
  }
}

const CURSOR = { stroke: 'var(--border-hover)', strokeWidth: 1 }

export interface MetricDatum {
  ts: number
  value: number | null
}

export interface MetricChartProps {
  data: MetricDatum[]
  from: number
  to: number
  domain: [number, number]
  ticks: number[]
  format: (v: number) => string
  readoutText: (v: number) => string
  stroke: string
  step?: boolean
}

/**
 * One series in its own panel: grid, one line, and on hover the value labels,
 * the times, a cursor and a readout. `step` draws a count that jumps when
 * someone joins or leaves, rather than a ramp that implies half a player.
 */
export function MetricChart({
  data,
  from,
  to,
  domain,
  ticks,
  format,
  readoutText,
  stroke,
  step = false,
}: MetricChartProps) {
  return (
    <div className="group/chart -mr-4 h-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={PLOT_MARGIN}>
          <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={[from, to]}
            ticks={timeTicks(from, to)}
            tick={XTick}
            height={X_GUTTER}
            axisLine={false}
            tickLine={false}
            interval={0}
          />
          <YAxis
            domain={domain}
            ticks={ticks}
            tick={yTick(format)}
            width={Y_GUTTER}
            axisLine={false}
            tickLine={false}
            interval={0}
          />
          <Tooltip
            cursor={CURSOR}
            isAnimationActive={false}
            offset={10}
            content={readout<MetricDatum>((d) => (d.value === null ? [] : [readoutText(d.value)]))}
          />
          <Line
            type={step ? 'stepAfter' : 'monotone'}
            dataKey="value"
            stroke={stroke}
            strokeWidth={2}
            dot={false}
            activeDot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
