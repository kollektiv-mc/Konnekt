import { AbortInstall, BrowseDirectory, InstallServer } from '../../wailsjs/go/main/App'
import { LOADER_LABELS } from '../lib/loaders'
import { errMsg, isRemoteBrowser } from '../lib/ipc'
import { useInstallStore } from '../stores/useInstallStore'
import { Button } from './ui/Button'
import { Dialog, DialogActions } from './ui/Dialog'
import { FormField } from './ui/FormField'
import { TextInput } from './ui/TextInput'
import { InstallLog } from './InstallLog'

export interface InstallerDetails {
  jarPath: string
  loader: string
  version: string
  mcVersion: string
}

export interface InstallResult {
  targetDir: string
  mcVersion: string
  loader: string
  /** The loader build the installer laid down, e.g. "21.1.72". */
  loaderVersion: string
}

function describe({ loader, version, mcVersion }: InstallerDetails): string {
  const name = LOADER_LABELS[loader] ?? 'Forge/NeoForge'
  const ver = version ? ` ${version}` : ''
  const mc = mcVersion ? ` for Minecraft ${mcVersion}` : ''
  return `${name}${ver} installer${mc}.`
}

/**
 * A Forge/NeoForge download installs a server rather than being one. This
 * offers to run it properly (`--installServer` into a directory the user picks)
 * instead of letting Konnekt launch the installer as if it were a jar.
 *
 * A view over `useInstallStore` and nothing more. It used to hold the phase,
 * the log and the error itself, which made its own promise — that closing never
 * blocks — false in the way that mattered: the install kept running and every
 * trace of it was gone. Now closing hides, the sidebar's process row brings it
 * back, and App owns the event listeners.
 *
 * Rendered from App, after <main>, so it sits above a maximized tile.
 */
export function ServerInstallModal() {
  const { installer, targetDir, phase, log, error, setTargetDir, begin, hide, fail } =
    useInstallStore()

  // openFor always sets one; this is the "never happens" guard that keeps the
  // rest of the component free of optional chaining.
  if (!installer) return null

  const running = phase === 'running'
  const done = phase === 'done'

  const browse = async () => {
    const path = await BrowseDirectory().catch(() => '')
    if (path) setTargetDir(path)
  }

  const install = async () => {
    if (!targetDir) return
    begin()
    try {
      await InstallServer(installer.jarPath, targetDir)
    } catch (err) {
      fail(errMsg(err))
    }
  }

  return (
    <Dialog open onClose={hide} title="Installer detected" layer="z-dialog">
      <p className="text-text-secondary m-0">{describe(installer)}</p>

      <FormField label="Install directory">
        <div className="flex gap-1.5">
          <TextInput
            label="Install directory"
            className="flex-1"
            value={targetDir}
            onChange={(e) => setTargetDir(e.target.value)}
            placeholder="Install directory"
            disabled={running || done}
          />
          {/* A native dialog on the desktop: not callable from a remote browser. */}
          {!isRemoteBrowser() && (
            <Button onClick={browse} disabled={running || done} aria-label="Browse">
              Browse
            </Button>
          )}
        </div>
      </FormField>

      <InstallLog lines={log} />

      {phase === 'failed' && <p className="text-danger m-0">{error}</p>}
      {done && <p className="text-accent m-0">Install complete.</p>}
      {running && <p className="text-text-muted m-0">Closing this does not stop the install.</p>}

      <DialogActions>
        <Button onClick={hide}>{done ? 'Not now' : 'Close'}</Button>
        {done ? (
          // The add-server form is already open behind this, filled in by the
          // install:finished listener, so finishing here is just a dismissal.
          <Button onClick={hide}>Add server</Button>
        ) : running ? (
          <Button variant="danger" onClick={() => void AbortInstall().catch(() => {})}>
            Abort install
          </Button>
        ) : (
          <Button onClick={install} disabled={!targetDir}>
            {phase === 'failed' ? 'Retry install' : 'Install server'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
