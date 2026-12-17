import { useMemo } from 'react'
import { useNotificationsStore } from '../../stores/useNotificationsStore'
import { FadeText } from '../../components/ui/FadeText'
import { FillList } from '../../components/ui/FillList'
import { useTileShape } from '../TileWrapper/useTileShape'
import { KIND_LABEL, KIND_TONE } from './kindFilter'

/** The newest notifications on the dashboard, in the detail the tile's shape has room for. */
export function NotificationsFace() {
  const shape = useTileShape()
  const items = useNotificationsStore((s) => s.items)
  const newest = useMemo(() => [...items].reverse(), [items])

  if (newest.length === 0) return <p className="text-text-muted m-0">No notifications yet</p>

  return (
    <FillList
      items={newest}
      rowHeight={32}
      keyOf={(n) => String(n.id)}
      moreClass={shape === 'column' ? 'pl-4' : 'pl-[52px]'}
    >
      {(n) => (
        <div
          className={`hover:bg-hover -mx-2 flex h-full min-w-0 flex-1 items-center px-2 ${
            shape === 'column' ? 'gap-2.5' : 'gap-3'
          }`}
        >
          {shape === 'column' ? (
            <span className={`size-1.5 shrink-0 bg-current ${KIND_TONE[n.kind]}`} />
          ) : (
            <span className={`w-10 shrink-0 ${KIND_TONE[n.kind]}`}>{n.timestamp}</span>
          )}
          <FadeText className="flex-1">{n.text}</FadeText>
          {shape === 'wide' && (
            <span className="bg-active-surface text-text-secondary shrink-0 px-1.5 py-0.5 text-xs">
              {KIND_LABEL[n.kind]}
            </span>
          )}
        </div>
      )}
    </FillList>
  )
}
