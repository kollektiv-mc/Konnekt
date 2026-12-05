import { untilMs } from '../../lib/format'
import { FillList } from '../../components/ui/FillList'
import { useScheduler } from '../../hooks/useScheduler'
import { Section, SectionEmpty } from './Section'

const ROW_HEIGHT = 28

/**
 * Which automations are armed, and when each next fires.
 *
 * Enabled graphs only. A disabled graph is not going to do anything, so listing
 * it here would be padding a "what is running" answer with what is not.
 *
 * The cheapest section on the page: `useScheduler` wraps `useSchedulerStore`,
 * so this reads state the tile already hydrated rather than fetching again, and
 * the next-run times arrive on the backend's per-minute push.
 *
 * It takes the server for the same reason the scheduler tile does: the store
 * holds one server's graphs at a time, and this section has to be asking about
 * the same one the page around it is (#236).
 */
export function SchedulesSection({ serverId }: { serverId: string }) {
  const { graphs, nextRuns, loading, hydrated, error } = useScheduler(serverId)
  const enabled = graphs.filter((g) => g.enabled)

  return (
    <Section tileId="scheduler" label="Schedules" meta={enabled.length || undefined}>
      {enabled.length === 0 ? (
        <SectionEmpty>
          {loading && !hydrated ? 'Loading' : error ? 'Scheduler unavailable' : 'Nothing scheduled'}
        </SectionEmpty>
      ) : (
        <FillList items={enabled} rowHeight={ROW_HEIGHT} keyOf={(g) => g.id}>
          {(g) => {
            const next = nextRuns[g.id]
            return (
              <div className="flex w-full min-w-0 items-center gap-3">
                <span className="fade-end min-w-0 flex-1 overflow-hidden whitespace-nowrap">
                  {g.name || g.id}
                </span>
                <span className="text-text-muted shrink-0">{next > 0 ? untilMs(next) : '—'}</span>
              </div>
            )
          }}
        </FillList>
      )}
    </Section>
  )
}
