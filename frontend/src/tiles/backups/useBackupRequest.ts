import { useState } from 'react'
import { StopServer } from '../../../wailsjs/go/main/App'
import { useServerStore } from '../../stores/useServerStore'

/**
 * Starting a full-server backup from a button. A running server asks first
 * (back up now with its saves flushed, or stop it cleanly); a stopped one
 * backs up at once. The face and the page both start one this way.
 */
export function useBackupRequest(serverId: string, create: () => Promise<void>, creating: boolean) {
  const running = useServerStore((s) => s.status.running)
  const [asking, setAsking] = useState(false)
  const [stopping, setStopping] = useState(false)

  const request = () => {
    if (running) setAsking(true)
    else void create()
  }

  const backUpNow = () => {
    setAsking(false)
    void create()
  }

  const stopAndBackUp = async () => {
    setAsking(false)
    setStopping(true)
    try {
      await StopServer(serverId)
    } catch {
      /* server may already be stopped */
    }
    setStopping(false)
    await create()
  }

  return {
    asking,
    cancel: () => setAsking(false),
    request,
    backUpNow,
    stopAndBackUp,
    busy: creating || stopping,
    label: stopping ? 'Stopping server…' : creating ? 'Backing up…' : 'Back up now',
  }
}
