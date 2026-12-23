import { useEffect, useMemo, useState } from 'react'
import { pendingChanges, snapshot } from './modList'
import type { Baseline } from './modList'
import type { InstalledMod } from './useMods'

/**
 * What changed since the server started and takes effect at its next start.
 * While the server is stopped every change applies at once, so the reference
 * follows the list; it freezes the moment the server runs.
 *
 * shortcut: the reference is what this window has seen. A change made before
 * the app opened on an already running server is not listed, and an empty list
 * takes no reference, so the first file added to an empty folder goes unlisted.
 * Revisit if the backend records the start-up state.
 */
export function usePendingChanges(installed: readonly InstalledMod[], running: boolean) {
  const [baseline, setBaseline] = useState<Baseline | null>(null)
  // Not keyed on the reference itself: every snapshot is a new Map, and the
  // effect would run again for each one it takes.
  useEffect(() => {
    if (installed.length === 0) return
    setBaseline((prev) => (running && prev ? prev : snapshot(installed)))
  }, [installed, running])

  return useMemo(
    () => (running && baseline ? pendingChanges(baseline, installed) : { pending: [], removed: 0 }),
    [running, baseline, installed],
  )
}
