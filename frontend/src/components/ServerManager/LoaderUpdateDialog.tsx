import { useState } from 'react'
import { useLoaderStore } from '../../stores/useLoaderStore'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { InstallLog } from '../InstallLog'
import { Button } from '../ui/Button'
import { Dialog, DialogActions } from '../ui/Dialog'
import { Toggle } from '../ui/Toggle'

/**
 * The confirm-and-watch dialog for an in-place loader update.
 *
 * It names the files that get rewritten rather than saying "this may modify
 * your server": those three are exactly what the backend snapshots, so the
 * warning and the safety net describe the same thing.
 *
 * A view over `useLoaderStore`, rendered from App rather than from the panel
 * that starts the update. That is what makes closing free — the update keeps
 * running, the log keeps filling, and the sidebar's process row opens this
 * again — and what puts it above a maximized tile.
 *
 * **A job outranks a pending selection.** A running update is the thing the
 * sidebar row points at, so if one exists this shows it whatever the panel was
 * last clicked on. Picking a second version while one runs used to overwrite
 * the running job here, which is how the row came to open a refusal instead of
 * the update it belonged to.
 */
export function LoaderUpdateDialog() {
  const {
    phase,
    log,
    updateError,
    rolledBack,
    jobServerId,
    jobFrom,
    jobTarget,
    pending,
    startError,
    versions,
    startUpdate,
    openUpdate,
    hideDialog,
  } = useLoaderStore()
  const configs = useServerConfigStore((s) => s.configs)
  const [fullBackup, setFullBackup] = useState(false)

  const hasJob = phase !== 'idle'
  const running = phase === 'running'
  const done = phase === 'done'
  const failed = phase === 'failed'

  // Nothing to show: no job, and no version picked.
  if (!hasJob && !pending) return null

  // One source for the name, so a job recovered from an event alone still has
  // one — the event carries an id, not a name.
  const serverId = hasJob ? jobServerId : pending!.serverId
  const serverName = configs.find((c) => c.id === serverId)?.name ?? 'This server'
  const version = hasJob ? jobTarget : pending!.target.version
  const from = hasJob ? jobFrom : pending!.from

  const begin = () => {
    if (!pending) return
    // The store records the refusal and the dialog renders it; rethrowing past
    // a click handler would only surface as an unhandled rejection.
    startUpdate(pending.serverId, pending.target.version, fullBackup).catch(() => {})
  }

  // Retrying turns the failed job back into a pending selection, so it goes
  // through the same confirm as any other start. Needs the full LoaderVersion,
  // which the job only knows as a string — absent if the list has not loaded,
  // in which case the panel is the way back.
  const retryTarget = failed ? versions.find((v) => v.version === jobTarget) : undefined
  const retry = () => {
    if (retryTarget) openUpdate({ id: jobServerId, name: serverName }, jobFrom, retryTarget)
  }

  return (
    <Dialog
      open
      onClose={hideDialog}
      layer="z-dialog"
      title={done ? 'Loader updated' : failed ? 'Update failed' : 'Update the loader'}
    >
      {!hasJob && pending && (
        <>
          <p className="text-text-secondary m-0">
            {serverName} will move from{' '}
            <span className="text-text-primary">{from || 'an unknown build'}</span> to{' '}
            <span className="text-text-primary">{version}</span>
            {!pending.target.stable && <span className="text-warning"> (beta)</span>}.
          </p>
          <p className="text-text-muted m-0">
            This runs the official installer in the server folder. It rewrites{' '}
            <span className="text-text-secondary">run.sh</span>,{' '}
            <span className="text-text-secondary">run.bat</span> and{' '}
            <span className="text-text-secondary">user_jvm_args.txt</span>, and adds a new libraries
            folder. Konnekt copies those three files first and puts them back if the install fails.
            Your worlds, mods and configs are not touched.
          </p>

          <div className="flex items-center justify-between gap-3">
            <span className="text-text-secondary">Back up the whole server first</span>
            <Toggle
              label="Back up the whole server first"
              checked={fullBackup}
              onChange={setFullBackup}
            />
          </div>
        </>
      )}

      {running && (
        <p className="text-text-secondary m-0">
          {serverName} is updating from{' '}
          <span className="text-text-primary">{from || 'an unknown build'}</span> to{' '}
          <span className="text-text-primary">{version}</span>. Closing this does not stop it.
        </p>
      )}

      <InstallLog lines={log} maxHeight="max-h-56" />

      {/* A refused start, not an outcome: it sits beside whatever else is on
          screen rather than replacing it. */}
      {startError && (
        <p className="text-warning m-0 break-words">Could not start another update: {startError}</p>
      )}

      {failed && (
        <div className="flex flex-col gap-1">
          <span className="text-danger break-words">{updateError}</span>
          <span className="text-text-muted">
            {rolledBack
              ? 'The previous launch files were restored, so the server still starts on ' +
                (from || 'its previous build') +
                '.'
              : 'Nothing was changed in the server folder.'}
          </span>
        </div>
      )}

      {done && <p className="text-accent m-0">Now on {version}. Start the server to pick it up.</p>}

      <DialogActions>
        {/* Never disabled: the state is in the store, so closing is free. */}
        <Button onClick={hideDialog}>{done ? 'Done' : !hasJob ? 'Cancel' : 'Close'}</Button>
        {retryTarget && <Button onClick={retry}>Try again</Button>}
        {!hasJob && pending && (
          <Button onClick={begin} disabled={pending.starting}>
            {pending.starting ? 'Starting…' : `Update to ${version}`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
