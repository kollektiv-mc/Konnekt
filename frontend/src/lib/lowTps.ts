const WARN_BELOW = 14
const CLEAR_AT = 15
const HOLD_MS = 30_000
// Snapshots come every 5 s. A much longer hole means the server was down or the
// computer slept, and what was seen before it says nothing about now.
const GAP_MS = 20_000

export interface TpsSnapshot {
  tps: number
  timestamp: number
  serverID?: string
}

interface Watch {
  warned: boolean
  /** When the change now being waited out began, or null while there is none. */
  since: number | null
  last: number
}

/**
 * Says which stats snapshot should raise the low-TPS warning: the one where TPS
 * has been low for 30 seconds. It warns again only once TPS has been back for as
 * long, so a chunk load raises nothing and an uneven dip raises one warning.
 * Each server is watched on its own.
 */
export function createLowTpsWatch() {
  const watches = new Map<string, Watch>()
  return (snap: TpsSnapshot): boolean => {
    const id = snap.serverID ?? ''
    let w = watches.get(id)
    if (!w || snap.timestamp - w.last > GAP_MS) {
      w = { warned: false, since: null, last: snap.timestamp }
      watches.set(id, w)
    }
    w.last = snap.timestamp
    // 0 and -1 both mean TPS is not measured.
    const changing = w.warned ? snap.tps >= CLEAR_AT : snap.tps > 0 && snap.tps < WARN_BELOW
    if (!changing) {
      w.since = null
      return false
    }
    w.since ??= snap.timestamp
    // Half a second of slack: the snapshots land a few milliseconds early or late.
    if (snap.timestamp - w.since < HOLD_MS - 500) return false
    w.warned = !w.warned
    w.since = null
    return w.warned
  }
}
