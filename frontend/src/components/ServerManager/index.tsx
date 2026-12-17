import { useEffect, useState } from 'react'
import { useInstallStore } from '../../stores/useInstallStore'
import { useLoaderStore } from '../../stores/useLoaderStore'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { useUiStore } from '../../stores/useUiStore'
import { Dialog } from '../ui/Dialog'
import { LoaderPanel } from './LoaderPanel'
import { ServerDetail } from './ServerDetail'
import { ServerEditForm } from './ServerEditForm'

/** The selection that means "add a server" rather than a config id. */
export const NEW_SERVER = 'new'

/**
 * Adding a server, or editing one: a panel over the dimmed window
 * (docs/design/app/Add-server.dc.html). The server tabs in the top bar are the
 * list, and choosing one closes this.
 *
 * Rendered from App, after <main>, so it sits above a maximized tile: the
 * order is `z-modal` over `z-overlay` (lib/layers.ts), and the two job dialogs
 * and the disconnect confirm are `z-dialog` siblings above it.
 */
export function ServerManager() {
  const { configs, clearError } = useServerConfigStore()
  const {
    serverManagerOpen: open,
    serverManagerSelection: selection,
    closeServerManager,
    setPendingDisconnect,
    pendingDisconnect,
  } = useUiStore()
  const installOpen = useInstallStore((s) => s.open)
  const hideInstall = useInstallStore((s) => s.hide)
  const installResult = useInstallStore((s) => s.result)
  const clearResult = useInstallStore((s) => s.clearResult)
  const loaderDialogOpen = useLoaderStore((s) => s.dialogOpen)
  const hideLoaderDialog = useLoaderStore((s) => s.hideDialog)
  const loaderPhase = useLoaderStore((s) => s.phase)

  // Bumped after a finished loader update, so the detail and loader panels
  // re-read the install from disk.
  const [refreshKey, setRefreshKey] = useState(0)

  const isNew = selection === NEW_SERVER
  const found = configs.find((c) => c.id === selection) ?? null
  // The dialog fades out after a disconnect or a save, by which time the
  // config may be gone, so it keeps showing the last one it had.
  const [kept, setKept] = useState(found)
  if (found && found !== kept) setKept(found)
  const current = found ?? kept
  const showing = open && (isNew || found !== null)

  // A stale message from a previous visit would read as a failure of whatever
  // the user is about to touch.
  useEffect(() => {
    if (open) clearError()
  }, [open, clearError])

  // A finished loader update changes what is installed, which both panels show.
  useEffect(() => {
    if (loaderPhase === 'done') setRefreshKey(Date.now())
  }, [loaderPhase])

  // Disconnecting from in here removes the config the panel is about. The top
  // bar reads the same flag, and would keep a tab selected that is gone.
  useEffect(() => {
    if (open && !isNew && found === null) closeServerManager()
  }, [open, isNew, found, closeServerManager])

  // The dialogs raised from in here are siblings of this one, and Escape
  // reaches whichever listener registered first: this one's. It closes the
  // topmost surface itself, so the key never closes the manager from under one.
  const onEscape = () => {
    // An open dropdown takes the key to close its list, and its own handler
    // runs after this one.
    if (
      document.querySelector(
        '[role=combobox][aria-expanded=true], [aria-haspopup][aria-expanded=true]',
      )
    )
      return
    if (installOpen) hideInstall()
    else if (loaderDialogOpen) hideLoaderDialog()
    else if (pendingDisconnect) setPendingDisconnect(null)
    else closeServerManager()
  }

  const editing = !isNew && current ? current : null

  return (
    <Dialog
      open={showing}
      onClose={onEscape}
      title={editing ? editing.name : 'Add server'}
      layer="z-modal"
      size={editing ? 'lg' : 'md'}
    >
      <ServerEditForm
        // Remount on selection change so the form re-seeds cleanly.
        key={editing?.id ?? NEW_SERVER}
        config={editing}
        installed={editing ? null : installResult}
        submitLabel={editing ? 'Save' : 'Add server'}
        onCancel={closeServerManager}
        onDisconnect={editing ? () => setPendingDisconnect(editing.id) : undefined}
        onSaved={() => {
          if (!editing && installResult) clearResult()
          closeServerManager()
        }}
      >
        {editing && (
          <>
            <ServerDetail key={editing.id} config={editing} refreshKey={refreshKey} />
            <LoaderPanel config={editing} refreshKey={refreshKey} />
          </>
        )}
      </ServerEditForm>
    </Dialog>
  )
}
