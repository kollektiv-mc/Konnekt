import { useEffect, useState } from 'react'
import { GetServerSummary, OpenServerFolder, OpenServerLogs } from '../../../wailsjs/go/main/App'
import { LOADER_LABELS } from '../../lib/loaders'
import type { ServerConfig, ServerSummary } from '../../types'
import { hasWailsBridge, isRemoteBrowser, readOr } from '../../lib/ipc'
import { Field, Fields } from '../ui/Inspector'

/**
 * How the reported loader build was arrived at. A build read out of run.sh is
 * exactly what the next start will use; one carried over from the stored config
 * is the last thing Konnekt knew and can be stale, which is worth saying rather
 * than presenting both as equally current.
 */
const SOURCE_NOTES: Record<string, string> = {
  script: 'from the launcher script',
  libraries: 'found under libraries/',
  config: 'last known, install not readable',
}

interface Props {
  config: ServerConfig
  /** Bumped by the manager after a save, to re-read the summary from disk. */
  refreshKey?: number
}

/** A path that opens in the file manager, a file's as its folder, as in Settings, About. */
function FolderLink({ open, children }: { open: () => Promise<void>; children: string }) {
  const onClick = () => {
    if (hasWailsBridge()) open().catch(console.error)
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="hover:text-text-secondary cursor-pointer bg-transparent p-0 text-inherit"
    >
      {children}
    </button>
  )
}

/**
 * What this server actually is, read from the install
 * directory rather than from the stored config where the two can disagree.
 */
export function ServerDetail({ config, refreshKey = 0 }: Props) {
  const [summary, setSummary] = useState<ServerSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // No clear here: the manager keys this pane by server, so a switch mounts a
    // fresh one with no summary, and a refresh of the same server keeps showing
    // its last reading rather than blinking back to the stored config.
    setLoading(true)
    // A reply that lands after the server changed (or the panel closed) belongs
    // to someone else, so it is dropped rather than written over this one's.
    let cancelled = false
    // Reads degrade to defaults rather than surfacing an error: the panel below
    // still renders everything the stored config knows. `readOr` also covers the
    // no-bridge case, where the binding throws before a `.catch()` can attach.
    readOr(() => GetServerSummary(config.id), null)
      .then((s) => {
        if (!cancelled) setSummary(s)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [config.id, refreshKey])

  const loader = summary?.loader || config.loader
  const mcVersion = summary?.mcVersion || config.mcVersion
  const loaderVersion = summary?.loaderVersion || config.loaderVersion
  const sourceNote = summary?.loaderSource ? SOURCE_NOTES[summary.loaderSource] : undefined

  const path = summary?.workingDir || config.workingDir
  const launch = summary?.launchFile || '—'

  return (
    <Fields>
      <Field label="Status">
        {loading ? (
          'Reading install…'
        ) : summary?.running ? (
          <span className="text-accent">Running</span>
        ) : (
          'Stopped'
        )}
      </Field>
      <Field label="Minecraft">{mcVersion || '—'}</Field>
      <Field label="Loader">{LOADER_LABELS[loader] ?? (loader || 'Unknown')}</Field>
      <Field label="Build">
        {loaderVersion ? (
          <>
            {loaderVersion}
            {sourceNote && <span className="text-text-muted"> · {sourceNote}</span>}
          </>
        ) : (
          '—'
        )}
      </Field>
      <Field label="Launch" copy={launch}>
        {launch}
      </Field>
      {/* Opening a folder happens on the desktop, so a remote browser copies the path instead. */}
      {isRemoteBrowser() || !path ? (
        <Field label="Path" copy={path}>
          {path || '—'}
        </Field>
      ) : (
        <>
          <Field label="Path">
            <FolderLink open={() => OpenServerFolder(config.id)}>{path}</FolderLink>
          </Field>
          <Field label="Log file">
            <FolderLink open={() => OpenServerLogs(config.id)}>logs/latest.log</FolderLink>
          </Field>
        </>
      )}
    </Fields>
  )
}
