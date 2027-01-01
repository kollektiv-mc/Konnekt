import type { StatsSnapshot } from './usePerformanceHistory'
import type { MetricChartProps } from './charts'
import { UNKNOWN, assessLoad, assessPlayers, assessTps, fmtTps } from './helpers'
import type { Assessment } from './helpers'

const MB_PER_GB = 1024
const PERCENT_TICKS = [0, 50, 100]
const percent = (v: number) => `${v}%`
// What the two load charts share: a percentage axis and the quiet line.
const LOAD_CHART = {
  domain: [0, 100] as [number, number],
  ticks: PERCENT_TICKS,
  format: percent,
  stroke: 'var(--text-muted)',
}
// The TPS plot runs a little past 20 so the line at 20 does not sit on the
// panel's top edge.
const TPS_DOMAIN: [number, number] = [0, 22.7]
const TPS_TICKS = [0, 10, 20]
// The plot needs a ceiling before the server has reported its slot count.
const DEFAULT_MAX_PLAYERS = 20

export type MetricKey = 'tps' | 'cpu' | 'memory' | 'players'

export interface Metric {
  key: MetricKey
  title: string
  /** The page's figure: "4.3 of 6.0 GB", "5 of 20". */
  figure: string
  /** The face's figure: "4.3 GB", "5". */
  short: string
  assessment: Assessment
  /** Everything a plot of this series needs, for the page's chart and the faces' sparkline. */
  chart: Omit<MetricChartProps, 'from' | 'to'>
}

interface Input {
  samples: StatsSnapshot[]
  /** The newest sample of the whole history, which the figures read. */
  latest: StatsSnapshot | undefined
  running: boolean
  reachable: boolean
  maxPlayers: number
}

/**
 * The four series the Performance page, its faces and the Overview page draw,
 * with the figure and the assessment word each carries.
 *
 * A stopped server answers and says so; an unreachable backend says nothing.
 * Either way the last sample is old, so its figures are not shown as current.
 */
export function buildMetrics({ samples, latest, running, reachable, maxPlayers }: Input): Metric[] {
  const live = reachable && running && latest !== undefined
  const offline: Assessment = {
    word: reachable ? 'Offline' : 'Unreachable',
    tone: 'text-text-muted',
  }
  const ramTotalGB = latest ? latest.ramTotalMB / MB_PER_GB : 0
  const ramPct = latest && latest.ramTotalMB > 0 ? (latest.ramUsedMB / latest.ramTotalMB) * 100 : 0
  const playerMax = maxPlayers > 0 ? maxPlayers : DEFAULT_MAX_PLAYERS
  const memoryKnown = live && ramTotalGB > 0
  // Without a reported slot count there is nothing to judge the players against.
  const playerLoad: Assessment =
    live && maxPlayers > 0 ? assessPlayers(latest.players, maxPlayers) : UNKNOWN
  const usedGB = latest ? (latest.ramUsedMB / MB_PER_GB).toFixed(1) : ''

  return [
    {
      key: 'tps',
      title: 'TPS',
      figure: live ? fmtTps(latest.tps) : '—',
      short: live ? fmtTps(latest.tps) : '—',
      assessment: live ? assessTps(latest.tps) : offline,
      chart: {
        data: samples.map((s) => ({ ts: s.timestamp, value: s.tps < 0 ? null : s.tps })),
        domain: TPS_DOMAIN,
        ticks: TPS_TICKS,
        format: String,
        readoutText: (v) => `${v.toFixed(1)} TPS`,
        stroke: 'var(--accent)',
      },
    },
    {
      key: 'cpu',
      title: 'CPU',
      figure: live ? `${Math.round(latest.cpuPercent)}%` : '—',
      short: live ? `${Math.round(latest.cpuPercent)}%` : '—',
      assessment: live ? assessLoad(latest.cpuPercent) : offline,
      chart: {
        ...LOAD_CHART,
        data: samples.map((s) => ({ ts: s.timestamp, value: Math.round(s.cpuPercent) })),
        readoutText: (v) => `${v}% CPU`,
      },
    },
    {
      key: 'memory',
      title: 'Memory',
      figure: memoryKnown ? `${usedGB} of ${ramTotalGB.toFixed(1)} GB` : '—',
      short: memoryKnown ? `${usedGB} GB` : '—',
      assessment: live ? assessLoad(ramPct) : offline,
      chart: {
        ...LOAD_CHART,
        data: samples.map((s) => ({
          ts: s.timestamp,
          value: s.ramTotalMB > 0 ? Math.round((s.ramUsedMB / s.ramTotalMB) * 100) : null,
        })),
        readoutText: (v) => `${((v / 100) * ramTotalGB).toFixed(1)} GB`,
      },
    },
    {
      key: 'players',
      title: 'Players',
      figure: live
        ? maxPlayers > 0
          ? `${latest.players} of ${maxPlayers}`
          : String(latest.players)
        : '—',
      short: live ? String(latest.players) : '—',
      assessment: live ? playerLoad : offline,
      chart: {
        data: samples.map((s) => ({ ts: s.timestamp, value: s.players })),
        domain: [0, playerMax],
        ticks: [...new Set([0, Math.round(playerMax / 2), playerMax])],
        format: String,
        readoutText: (v) => `${v} ${v === 1 ? 'player' : 'players'}`,
        stroke: 'var(--text-muted)',
        step: true,
      },
    },
  ]
}
