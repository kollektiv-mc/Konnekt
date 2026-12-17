import { useCallback, useEffect, useState } from 'react'
import { GetScheduleRunHistory } from '../../../wailsjs/go/main/App'
import type { models } from '../../../wailsjs/go/models'

const NO_RUNS: models.RunRecord[] = []

/**
 * The server's run history, newest first. It reloads when `signal` changes
 * identity, which the next-run push does after every run and mutation and once
 * a minute, and when `refresh` is called. The backend has no run event that
 * carries a server id, so the push stands in for one.
 */
export function useRunHistory(serverId: string, signal: unknown) {
  const [runs, setRuns] = useState(NO_RUNS)
  const [pulse, setPulse] = useState(0)

  useEffect(() => {
    let current = true
    const load = async () => {
      try {
        const list = await GetScheduleRunHistory(serverId)
        if (current) setRuns(list ?? NO_RUNS)
      } catch {
        // Advice for a table: a failed read leaves the last list, and the next push asks again.
      }
    }
    void load()
    return () => {
      current = false
    }
  }, [serverId, signal, pulse])

  const refresh = useCallback(() => setPulse((n) => n + 1), [])
  return { runs, refresh }
}
