import { useMemo, useState } from 'react'
import { useNotificationsStore } from '../../stores/useNotificationsStore'
import { Button } from '../../components/ui/Button'
import { FadeText } from '../../components/ui/FadeText'
import { Panel, Page } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { FILTER_OPTIONS, KIND_LABEL, KIND_TEXT, matchesFilter } from './kindFilter'
import type { KindFilter } from './kindFilter'

export function NotificationsPage() {
  const items = useNotificationsStore((s) => s.items)
  const clear = useNotificationsStore((s) => s.clear)
  const [filter, setFilter] = useState<KindFilter>('all')

  const filtered = useMemo(
    () => [...items].reverse().filter((item) => matchesFilter(item.kind, filter)),
    [items, filter],
  )

  return (
    <Page>
      <Panel className="flex-1 py-2">
        <div className="flex shrink-0 items-center gap-2 px-3 pt-2 pb-3">
          <h1 className="m-0 text-sm font-semibold">Notifications</h1>
          <div className="ml-2">
            <Segmented options={FILTER_OPTIONS} value={filter} onChange={setFilter} label="Kind" />
          </div>
          <Button variant="quiet" className="ml-auto" onClick={clear}>
            Clear all
          </Button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {items.length === 0 ? (
            <p className="text-text-muted m-0 flex flex-1 items-center justify-center">
              No notifications yet
            </p>
          ) : filtered.length === 0 ? (
            <p className="text-text-muted m-0 flex flex-1 items-center justify-center">
              No matching notifications
            </p>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="hover:bg-hover grid shrink-0 grid-cols-[90px_minmax(0,1fr)] items-baseline gap-3 p-3"
              >
                <span className="text-text-muted">{item.timestamp}</span>
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className={`min-w-0 flex-1 ${KIND_TEXT[item.kind]}`}>
                    <FadeText>{item.text}</FadeText>
                  </span>
                  <span className="bg-active-surface text-text-secondary shrink-0 px-2 py-0.5">
                    {KIND_LABEL[item.kind]}
                  </span>
                </span>
              </div>
            ))
          )}
        </div>
      </Panel>
    </Page>
  )
}
