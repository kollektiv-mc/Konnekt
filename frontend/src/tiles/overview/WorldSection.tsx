import { fmtBytes, relativeMs } from '../../lib/format'
import { FadeText } from '../../components/ui/FadeText'
import { Figure } from '../../components/ui/Figure'
import { useWorlds } from '../worlds/useWorlds'
import { Section, SectionEmpty } from './Section'

/**
 * The world the server is actually running, and how big it has got.
 *
 * `useWorlds` rather than the worlds tile's list: this block names one world,
 * not all of them. Nothing here reaches `scene/WorldsScene`, so the page never
 * pulls three.js.
 */
export function WorldSection() {
  const { worlds, loading, error } = useWorlds()
  const active = worlds.find((w) => w.active)

  return (
    <Section tileId="worlds" label="Active world">
      {!active ? (
        <SectionEmpty>
          {loading ? 'Loading' : error ? 'Worlds unavailable' : 'No active world'}
        </SectionEmpty>
      ) : (
        <div className="flex min-h-0 flex-col gap-3">
          <Figure value={fmtBytes(active.totalSize)} label={active.name} />
          <FadeText className="text-text-muted">
            {[
              active.meta?.found ? active.meta.difficulty : null,
              active.meta?.found ? active.meta.version : null,
              active.modified ? relativeMs(active.modified) : null,
            ]
              .filter(Boolean)
              .join(', ') || '—'}
          </FadeText>
        </div>
      )}
    </Section>
  )
}
