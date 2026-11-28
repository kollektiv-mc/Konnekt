import { useEffect } from 'react'
import { EventsOn } from '../../wailsjs/runtime/runtime'
import { useRemoteStore } from '../stores/useRemoteStore'
import { EVENTS } from '../lib/constants'
import { isRemoteBrowser } from '../lib/ipc'
import { emitRequestNotification } from '../lib/notify'

/** "SaveServerConfig" as "save server config": the method's name, never its arguments. */
function actionWords(method: string): string {
  return method.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
}

/** Narrows a `remote:stepup` payload; anything else is ignored. */
function stepUpNotice(payload: unknown): { kind: 'info' | 'warn'; text: string } | null {
  if (typeof payload !== 'object' || payload === null) return null
  const { device, method, outcome } = payload as Record<string, unknown>
  if (outcome === 'locked') {
    return {
      kind: 'warn',
      text: 'Authenticator approval was switched off after too many wrong codes.',
    }
  }
  if (outcome === 'approved' && typeof device === 'string' && typeof method === 'string') {
    return { kind: 'info', text: `${device} used the authenticator to ${actionWords(method)}.` }
  }
  return null
}

/**
 * Keeps `useRemoteStore` in step with the backend.
 *
 * Mounted **once, in `App`**, like `useCommandsSync`: the Settings pane, the
 * prompts and the title bar's indicator all read the store, and a device
 * waiting for approval has to raise its prompt whether or not Settings is open.
 *
 * `remote:changed` carries no payload. It says something changed (the listener
 * started or idled out, a device is waiting, a session began, an admin call
 * wants an answer) and this re-reads, so there is one description of the state
 * and it is the backend's.
 *
 * `remote:stepup` says an admin call was approved by authenticator code or
 * that approving by code switched itself off. Nothing waits on the desktop
 * for it, so it is a notification and a re-read for the Settings switch.
 *
 * In a browser served by the listener this does nothing: the event never
 * crosses the wire and the getter is one a remote client cannot call.
 */
export function useRemoteSync(): void {
  useEffect(() => {
    if (isRemoteBrowser()) return
    const refresh = useRemoteStore.getState().refresh
    void refresh()
    let off = () => {}
    try {
      off = EventsOn(EVENTS.REMOTE_CHANGED, () => {
        void refresh()
      })
    } catch {
      /* non-Wails context */
    }
    let offStepUp = () => {}
    try {
      offStepUp = EventsOn(EVENTS.REMOTE_STEPUP, (payload: unknown) => {
        const notice = stepUpNotice(payload)
        if (notice) emitRequestNotification(notice.kind, notice.text)
        void refresh()
      })
    } catch {
      /* non-Wails context */
    }
    return () => {
      for (const unsubscribe of [off, offStepUp]) {
        try {
          unsubscribe()
        } catch {
          /* teardown no-op */
        }
      }
    }
  }, [])
}
