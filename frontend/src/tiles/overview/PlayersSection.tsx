import { FillList } from '../../components/ui/FillList'
import { Tag } from '../../components/ui/Tag'
import { usePlayers } from '../players/usePlayers'
import { Section, SectionEmpty } from './Section'

const ROW_HEIGHT = 28

/**
 * Who is on the server right now.
 *
 * Reads the roster hook and draws its own rows rather than another tile's
 * list: the hook already tells "nobody is online" apart from "the server did
 * not answer", which this page would otherwise get wrong in exactly the way
 * HEALTH_LOG records for 2026-08-20.
 *
 * Rows are not controls: picking a player opens kick and ban, and those belong
 * in the tile the header opens.
 */
export function PlayersSection({ serverId }: { serverId: string }) {
  const { players, reachable } = usePlayers(serverId)

  return (
    <Section tileId="players" label="Players" meta={players.length || undefined}>
      {players.length === 0 ? (
        <SectionEmpty>{reachable ? 'No players online' : 'Server unreachable'}</SectionEmpty>
      ) : (
        <FillList items={players} rowHeight={ROW_HEIGHT} keyOf={(p) => p.name}>
          {(p) => (
            <div className="flex w-full min-w-0 items-center gap-2">
              <span
                className={`fade-end min-w-0 flex-1 overflow-hidden whitespace-nowrap ${p.online ? 'text-text-primary' : 'text-text-muted'}`}
              >
                {p.name}
              </span>
              {p.opLevel > 0 && <Tag>OP{p.opLevel}</Tag>}
            </div>
          )}
        </FillList>
      )}
    </Section>
  )
}
