import type { WorldSystem } from './useWorlds'

const DAY_MS = 86_400_000

const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

/** "Today 10:55", "Yesterday 22:55", then "Wed 3 Dec": a backup's time at the width an inspector row has. */
export function backupWhen(ms: number, now = Date.now()): string {
  if (!ms) return '—'
  const time = new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  const days = Math.round((startOfDay(now) - startOfDay(ms)) / DAY_MS)
  if (days === 0) return `Today ${time}`
  if (days === 1) return `Yesterday ${time}`
  return new Date(ms).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

const DIMENSION_LABELS: Record<string, string> = {
  overworld: 'Overworld',
  nether: 'Nether',
  the_end: 'The End',
}

export function dimensionLabel(kind: string): string {
  return DIMENSION_LABELS[kind] ?? kind
}

/** "creative" to "Creative": the level.dat strings are lower case. */
export function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A world's share of its own size taken by each dimension, for the bars. */
export function dimensionShares(
  world: WorldSystem,
): { kind: string; size: number; share: number }[] {
  return world.dimensions.map((d) => ({
    kind: d.kind,
    size: d.size,
    share: world.totalSize > 0 ? Math.min(1, d.size / world.totalSize) : 0,
  }))
}
