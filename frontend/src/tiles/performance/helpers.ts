// The bands `tpsColor` and the assessments share.
const TPS_STEADY = 18
const TPS_STRAINED = 14
// Where a CPU or memory reading turns from Normal to High.
const LOAD_HIGH = 80

/** A TPS figure's tone: plain unless the server is struggling. */
export function tpsColor(tps: number): string {
  if (tps < 0) return 'text-text-faint'
  if (tps >= TPS_STEADY) return 'text-text-primary'
  if (tps >= TPS_STRAINED) return 'text-warning'
  return 'text-danger'
}

export function fmtTime(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

export function fmtTps(tps: number): string {
  return tps < 0 ? '—' : tps.toFixed(1)
}

export interface Assessment {
  word: string
  /** Text colour for the word: muted unless the state is worth a glance. */
  tone: string
}

const PLAIN = 'text-text-muted'

export function assessTps(tps: number): Assessment {
  if (tps >= TPS_STEADY) return { word: 'Steady', tone: PLAIN }
  if (tps >= TPS_STRAINED) return { word: 'Strained', tone: 'text-warning' }
  return { word: 'Lagging', tone: 'text-danger' }
}

/** CPU and memory share one reading: a percentage that is either fine or high. */
export function assessLoad(pct: number): Assessment {
  return pct >= LOAD_HIGH ? { word: 'High', tone: 'text-warning' } : { word: 'Normal', tone: PLAIN }
}

export function assessSlots(players: number, max: number): Assessment {
  const free = Math.max(max - players, 0)
  if (free === 0) return { word: 'Full', tone: PLAIN }
  return { word: `${free} ${free === 1 ? 'slot' : 'slots'} free`, tone: PLAIN }
}

/** The worst TPS dip in the samples, when it fell below the strained band. */
export function lowestTpsDip(
  samples: { timestamp: number; tps: number }[],
): { tps: number; ts: number } | null {
  let worst: { tps: number; ts: number } | null = null
  for (const s of samples) {
    if (s.tps >= 0 && s.tps < TPS_STRAINED && (worst === null || s.tps < worst.tps)) {
      worst = { tps: s.tps, ts: s.timestamp }
    }
  }
  return worst
}
