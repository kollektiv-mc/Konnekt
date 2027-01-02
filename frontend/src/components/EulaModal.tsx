import { useState } from 'react'
import { Button } from './ui/Button'
import { Dialog, DialogActions } from './ui/Dialog'
import { useRetained } from '../hooks/usePresence'
import { BrowserOpenURL } from '../../wailsjs/runtime/runtime'
import { AcceptEula, StartServer } from '../../wailsjs/go/main/App'
import { errMsg } from '../lib/ipc'
import { serverLabel, titled } from '../lib/serverTitle'
import { showToast } from '../lib/toast'

const MINECRAFT_EULA_URL = 'https://aka.ms/MinecraftEULA'

interface Props {
  /** The server whose start was refused, or null while nothing is asked. */
  serverId: string | null
  onClose: () => void
}

export function EulaModal({ serverId, onClose }: Props) {
  const [loading, setLoading] = useState(false)
  // Kept through the closing fade, when the id is already null.
  const shownId = useRetained(serverId)

  const openEula = () => {
    try {
      BrowserOpenURL(MINECRAFT_EULA_URL)
    } catch {
      /* non-Wails context */
    }
  }

  const handleAccept = async () => {
    if (serverId === null) return
    setLoading(true)
    try {
      await AcceptEula(serverId)
      await StartServer(serverId)
    } catch (err) {
      showToast({
        category: 'errors',
        tone: 'error',
        title: titled('Server not started', serverId),
        text: errMsg(err),
      })
    } finally {
      setLoading(false)
      onClose()
    }
  }

  // z-dialog, not z-modal: this prompt is raised by the server:eula-required
  // event rather than by a click, so it can open while the server manager or
  // Settings (both z-modal, rendered after it) is already up. On the same layer
  // it lost that tie on document order and the server appeared to refuse to
  // start with no prompt (#256). What opens on top of a modal is a dialog, by
  // the scale's own rule (lib/layers.ts).
  return (
    <Dialog
      open={serverId !== null}
      onClose={() => {
        if (!loading) onClose()
      }}
      title="EULA required"
      layer="z-dialog"
      size="sm"
    >
      <p className="text-text-secondary m-0">
        {serverLabel(shownId ?? undefined) || 'The server'} needs you to accept the Minecraft End
        User License Agreement before it can run.
      </p>
      <button
        type="button"
        onClick={openEula}
        className="text-text-secondary hover:text-text-primary duration-fast cursor-pointer self-start text-left underline transition-colors"
      >
        Read the Minecraft EULA
      </button>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Dismiss
        </Button>
        <Button variant="accent" onClick={handleAccept} disabled={loading}>
          {loading ? 'Starting…' : 'Accept & restart'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
