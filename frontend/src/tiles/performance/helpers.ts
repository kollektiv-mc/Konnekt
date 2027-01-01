// The bands `tpsColor` and the assessments share.
const TPS_NORMAL = 18
const TPS_CRITICAL = 14
// Where a CPU or memory reading turns from Normal to High.
const LOAD_HIGH = 80

/** A TPS figure's tone: plain unless the server is struggling. */
export function tpsColor(tps: number): string {
  if (tps < 0) return 'text-text-faint'
  if (tps >= TPS_NORMAL) return 'text-text-primary'
  if (tps >= TPS_CRITICAL) return 'text-warning'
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
/** A reading with nothing to judge it by carries no word. */
export const UNKNOWN: Assessment = { word: '', tone: PLAIN }

export function assessTps(tps: number): Assessment {
  // Negative means not measured, as on a server without RCON.
  if (tps < 0) return UNKNOWN
  if (tps >= TPS_NORMAL) return { word: 'Normal', tone: PLAIN }
  return { word: 'Low', tone: tps >= TPS_CRITICAL ? 'text-warning' : 'text-danger' }
}

/** CPU and memory share one reading: a percentage that is either fine or high. */
export function assessLoad(pct: number): Assessment {
  return pct >= LOAD_HIGH ? { word: 'High', tone: 'text-warning' } : { word: 'Normal', tone: PLAIN }
}

export function assessPlayers(players: number, max: number): Assessment {
  return { word: players >= max ? 'Full' : 'Normal', tone: PLAIN }
}

/** The worst TPS dip in the samples, when it fell into the critical band. */
export function lowestTpsDip(
  samples: { timestamp: number; tps: number }[],
): { tps: number; ts: number } | null {
  let worst: { tps: number; ts: number } | null = null
  for (const s of samples) {
    if (s.tps >= 0 && s.tps < TPS_CRITICAL && (worst === null || s.tps < worst.tps)) {
      worst = { tps: s.tps, ts: s.timestamp }
    }
  }
  return worst
}
