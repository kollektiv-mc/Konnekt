import type { ServerStatus } from '../../types'

export interface Phase {
  /** "Running", "Offline": the word alone. */
  word: string
  /** "Running, 3 h 12 min": the word with the uptime while it is up. */
  line: string
  /** Text colour: only a state worth a glance gets one. */
  tone: string
  /** Whether a live process is reporting, which is what the figures need. */
  online: boolean
}

/**
 * The backend's "3h 12m 0s" as "3 h 12 min". Seconds only show before the
 * first minute, so the line does not change every second.
 */
export function fmtUptime(uptime: string): string {
  const part = (unit: string) => Number(new RegExp(`(\\d+)${unit}`).exec(uptime)?.[1] ?? 0)
  const [h, m, s] = [part('h'), part('m'), part('s')]
  if (h > 0) return `${h} h ${m} min`
  if (m > 0) return `${m} min`
  return `${s} s`
}

/**
 * What the server is doing. A stopped server answers and says so; an
 * unreachable backend says nothing and leaves the figures holding whatever was
 * last known. The readouts stay keyed to running (a live process has real RAM
 * and uptime through starting and stopping); only the word reads the phase.
 */
export function serverPhase(reachable: boolean, status: ServerStatus): Phase {
  const online = reachable && status.running
  if (!reachable) return { word: 'Unreachable', line: 'Unreachable', tone: 'text-danger', online }
  if (status.state === 'starting')
    return { word: 'Starting', line: 'Starting', tone: 'text-warning', online }
  if (status.state === 'stopping')
    return { word: 'Stopping', line: 'Stopping', tone: 'text-warning', online }
  if (status.running) {
    return {
      word: 'Running',
      line: `Running, ${fmtUptime(status.uptime)}`,
      tone: 'text-accent',
      online,
    }
  }
  return { word: 'Offline', line: 'Offline', tone: 'text-text-muted', online }
}
