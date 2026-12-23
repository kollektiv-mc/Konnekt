import { Figure } from '../../components/ui/Figure'
import { Panel } from '../../components/ui/Panel'
import { useServerStore } from '../../stores/useServerStore'
import { tpsColor } from '../performance/helpers'
import { usePerformanceHistory } from '../performance/usePerformanceHistory'
import { buildMetrics } from '../performance/metrics'
import { fmtUptime, serverPhase } from './status'

/**
 * The page's headline: what the server is doing and the figures worth reading
 * before anything else.
 *
 * Reads the store, so it is live the moment the page opens rather than after a
 * fetch. The word is `serverPhase`'s, and the readouts hold whatever was last
 * known while the server is stopped or unreachable, so they read "—" instead.
 */
export function StatusBand({ serverId }: { serverId: string }) {
  const status = useServerStore((s) => s.status)
  const reachable = useServerStore((s) => s.reachable)
  const history = usePerformanceHistory(serverId)

  const phase = serverPhase(reachable, status)
  const latest = history[history.length - 1]
  const [tps, cpu, memory] = buildMetrics({
    samples: [],
    latest,
    running: status.running,
    reachable,
    maxPlayers: status.maxPlayers,
  })

  return (
    <Panel className="phone:p-3 shrink-0 p-4">
      <div className="phone:grid-cols-2 phone:gap-y-5 grid grid-cols-5 gap-6">
        <Figure
          label={phase.online ? `Up ${fmtUptime(status.uptime)}` : 'Status'}
          value={phase.word}
          valueClass={phase.tone}
        />
        <Figure label="Players" value={`${status.players} of ${status.maxPlayers}`} />
        <Figure
          label="TPS"
          value={tps.figure}
          valueClass={latest && phase.online ? tpsColor(latest.tps) : undefined}
        />
        <Figure label="CPU" value={cpu.figure} />
        <Figure label="Memory" value={memory.figure} />
      </div>
    </Panel>
  )
}
