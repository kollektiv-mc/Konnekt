import { fmtBytes, fmtClock, relativeMs } from '../../lib/format'
import { loaderLabel, usesPlugins } from '../../lib/loaders'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { FadeText } from '../../components/ui/FadeText'
import { useBackups } from '../backups/useBackups'
import { useScheduler } from '../../hooks/useScheduler'
import { useWorlds } from '../worlds/useWorlds'
import { useModCounts } from './useModCounts'

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-text-muted shrink-0">{label}</span>
      <span className="text-text-primary min-w-0 text-right">
        <FadeText>{value}</FadeText>
      </span>
    </div>
  )
}

function ModsFact({ serverId, plural }: { serverId: string; plural: string }) {
  const counts = useModCounts(serverId)
  let value = '—'
  if (counts) {
    value = String(counts.installed)
    if (counts.updates > 0)
      value += `, ${counts.updates} ${counts.updates === 1 ? 'update' : 'updates'}`
  }
  return <Fact label={plural} value={value} />
}

/**
 * The server's loose facts as label and value rows: next run, last backup,
 * world, version and, on a wide face, its mods. Read-only: every value comes
 * from another tile's hook and nothing here writes through it.
 *
 * Wide gives each row an equal share of the height, so the list beside the
 * figures and the chart ends on the chart's last line; otherwise the rows sit
 * at their own height.
 */
export function Facts({ serverId, wide }: { serverId: string; wide: boolean }) {
  const { graphs, nextRuns } = useScheduler(serverId)
  const { backups } = useBackups(serverId)
  const { worlds } = useWorlds()
  const config = useServerConfigStore((s) => s.configs.find((c) => c.id === serverId))

  // The soonest of the armed schedules; a disabled graph will not run.
  const next = graphs
    .filter((g) => g.enabled && nextRuns[g.id] > 0)
    .sort((a, b) => nextRuns[a.id] - nextRuns[b.id])[0]
  const world = worlds.find((w) => w.active)
  const version = config ? [config.loader && loaderLabel(config.loader), config.mcVersion] : []

  return (
    <div
      className={
        wide ? 'grid min-h-0 grid-rows-[repeat(5,minmax(0,1fr))]' : 'flex flex-col gap-2.5'
      }
    >
      <Fact
        label="Next run"
        value={next ? `${next.name || next.id}, ${fmtClock(nextRuns[next.id])}` : '—'}
      />
      <Fact label="Last backup" value={backups[0] ? relativeMs(backups[0].createdAt) : '—'} />
      <Fact label="World" value={world ? `${world.name}, ${fmtBytes(world.totalSize)}` : '—'} />
      <Fact label="Version" value={version.filter(Boolean).join(' ') || '—'} />
      {wide && (
        <ModsFact serverId={serverId} plural={usesPlugins(config?.loader) ? 'Plugins' : 'Mods'} />
      )}
    </div>
  )
}
