import { useEffect, useState } from 'react'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import { ModCheckUpdates, ModListInstalled } from '../../../wailsjs/go/main/App'
import { EVENTS } from '../../lib/constants'
import { readOr } from '../../lib/ipc'

export interface ModCounts {
  installed: number
  updates: number
}

/**
 * How many mods the server has and how many have an update waiting. The Mods
 * tile's own hook carries the browser and the install flow, which a count does
 * not need, so this asks the two bindings directly.
 */
export function useModCounts(serverId: string): ModCounts | null {
  const [counts, setCounts] = useState<ModCounts | null>(null)

  useEffect(() => {
    let stale = false
    const load = async () => {
      const installed = await readOr(() => ModListInstalled(serverId).then((l) => l ?? []), null)
      if (stale || installed === null) return
      setCounts((c) => ({ installed: installed.length, updates: c?.updates ?? 0 }))
      const updates = await readOr(() => ModCheckUpdates(serverId).then((l) => l ?? []), null)
      if (stale || updates === null) return
      setCounts({
        installed: installed.length,
        updates: updates.filter((u) => u.updateAvailable).length,
      })
    }
    load()

    let off: (() => void) | undefined
    try {
      off = EventsOn(EVENTS.MOD_CHANGED, (d?: { serverID?: string }) => {
        if (!d?.serverID || d.serverID === serverId) load()
      })
    } catch {
      /* Wails runtime unavailable in dev without backend */
    }
    return () => {
      stale = true
      off?.()
    }
  }, [serverId])

  return counts
}
