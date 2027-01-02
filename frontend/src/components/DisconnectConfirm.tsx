import { useCallback, useState } from 'react'
import { Button } from './ui/Button'
import { Dialog, DialogActions } from './ui/Dialog'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useServerStore } from '../stores/useServerStore'
import { useUiStore } from '../stores/useUiStore'

/**
 * Confirms removing a server from Konnekt. Rendered from App rather than
 * inside the page that raised it: an overlay nested in another overlay's
 * subtree cannot escape that overlay's stacking context.
 */
export function DisconnectConfirm() {
  const { configs, deleteConfig } = useServerConfigStore()
  const { pendingDisconnect, setPendingDisconnect } = useUiStore()

  // Kept through the closing fade, when the id is already null.
  const [shownId, setShownId] = useState(pendingDisconnect)
  if (pendingDisconnect && pendingDisconnect !== shownId) setShownId(pendingDisconnect)
  const close = useCallback(() => setPendingDisconnect(null), [setPendingDisconnect])

  const name = configs.find((c) => c.id === shownId)?.name ?? 'this server'

  // Without its tab, nothing in the app could stop a server that still runs.
  const running = useServerStore((s) => shownId !== null && s.runningById[shownId])

  const confirm = async () => {
    if (!pendingDisconnect) return
    try {
      await deleteConfig(pendingDisconnect)
    } catch {
      // Leave the dialog open: the server is still connected, and the store's
      // `error` says why.
      return
    }
    close()
  }

  return (
    <Dialog open={pendingDisconnect !== null} onClose={close} title="Disconnect server?" size="sm">
      <p className="text-text-secondary m-0">
        <span className="text-text-primary">{name}</span>{' '}
        {running
          ? 'is running. Stop it first.'
          : 'will be removed from Konnekt. Your server files and data stay where they are.'}
      </p>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        <Button variant="danger" onClick={confirm} disabled={running}>
          Disconnect
        </Button>
      </DialogActions>
    </Dialog>
  )
}
