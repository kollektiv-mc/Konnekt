// aislop-ignore-file code-quality/duplicate-block -- #313
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { TileProps } from '../../types'
import { useMods } from './useMods'
import { ModsFace } from './ModsFace'
import { useServerStore } from '../../stores/useServerStore'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { DetectServerLoader } from '../../../wailsjs/go/main/App'
import { usesPlugins } from '../../lib/loaders'
import { isRemoteBrowser, readOr } from '../../lib/ipc'

// Same specifier `lib/prefetch.ts` warms. The library, the browser and their
// dialogs are most of this tile's code and only the maximized face shows them.
const ModsLibrary = lazy(() => import('./ModsLibrary').then((m) => ({ default: m.ModsLibrary })))

function useServerKind(serverId: string): { kind: 'mods' | 'plugins'; detecting: boolean } {
  const config = useServerConfigStore((s) => s.configs.find((c) => c.id === serverId))
  const saveConfig = useServerConfigStore((s) => s.saveConfig)
  const [detecting, setDetecting] = useState(false)
  const detected = useRef(false)

  // Asked once per mount, not once per lifetime. The old gate skipped this
  // whenever a loader was stored, so a server described wrongly once stayed
  // that way: nothing re-derived it, and the two fields are what every Modrinth
  // query is filtered by.
  //
  // The backend decides what is worth keeping — it fills gaps, drops a stored
  // pair whose Minecraft version is not one, and clears a jar path pointing at
  // an installer. Validating any of that here would mean a second copy of those
  // rules on this side of the bridge, free to drift from the copy that counts.
  // So the answer is simply compared with what is stored, and written only when
  // it differs.
  useEffect(() => {
    if (detected.current) return
    if (!config) return
    // A NeoForge/Forge install has no jar path — detection falls back to the
    // working dir, so gate on having neither rather than on the jar.
    if (!config.jarPath && !config.workingDir) return

    detected.current = true
    setDetecting(true)
    readOr(() => DetectServerLoader(serverId), null)
      .then(async (cfg) => {
        if (!cfg) return
        const unchanged =
          cfg.loader === config.loader &&
          cfg.mcVersion === config.mcVersion &&
          cfg.jarPath === config.jarPath
        // SaveServerConfig is admin tier: remotely it would raise an approval prompt nobody asked for.
        if (unchanged || isRemoteBrowser()) return
        try {
          await saveConfig(cfg)
        } catch {
          // Deliberately not surfaced here: nobody clicked anything, so a banner
          // would blame the user for a sync they did not start. The store has
          // already recorded the message in its `error` before rethrowing (the
          // server manager shows it), and dropping the rethrow loses nothing:
          // the write only refreshes a value derived from the files on disk, so
          // a refused one leaves the stored config as it was and the next mount
          // asks again. detected stays true, so this mount does not retry.
        }
      })
      .finally(() => setDetecting(false))
  }, [serverId, config, saveConfig])

  const kind = usesPlugins(config?.loader) ? 'plugins' : 'mods'
  return { kind, detecting }
}

export function ModsTile({ serverId, maximized }: TileProps) {
  const mods = useMods(serverId)
  const running = useServerStore((s) => s.status.running)
  const { kind, detecting } = useServerKind(serverId)

  if (!maximized) {
    return (
      <ModsFace
        serverId={serverId}
        installed={mods.installed}
        updates={mods.updates}
        loading={mods.installedLoading}
        error={mods.installedError}
        kind={kind}
        detecting={detecting}
      />
    )
  }

  return (
    <Suspense fallback={<div className="h-full w-full" />}>
      <ModsLibrary serverId={serverId} mods={mods} running={running} kind={kind} />
    </Suspense>
  )
}
