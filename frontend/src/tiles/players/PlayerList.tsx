import type { Player } from '../../types'
import { FadeText } from '../../components/ui/FadeText'
import { Tag } from '../../components/ui/Tag'

interface Props {
  players: Player[]
  /** False once a roster fetch has failed — see usePlayers. */
  reachable: boolean
  onSelectPlayer: (player: Player) => void
}

/**
 * The roster as rows: a presence dot, the name, and an OP tag where earned.
 * The Overview panel's players section mounts it under its own header.
 *
 * It tells "nobody is online" apart from "the server did not answer", a
 * distinction the roster hook maintains (`emptyStates.test.tsx`).
 */
export function PlayerList({ players, reachable, onSelectPlayer }: Props) {
  if (players.length === 0) {
    return (
      <div className="text-text-muted flex h-full items-center justify-center">
        {reachable ? 'No players online' : 'Server unreachable'}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {players.map((p) => (
        <button
          key={p.name}
          onClick={() => onSelectPlayer(p)}
          className="hover:bg-hover flex w-full shrink-0 items-center gap-2 px-1 py-0.5 text-left"
        >
          <span className={`size-1.5 shrink-0 ${p.online ? 'bg-accent' : 'bg-text-faint'}`} />
          <span className="text-text-secondary min-w-0 flex-1">
            <FadeText>{p.name}</FadeText>
          </span>
          {p.opLevel > 0 && <Tag>OP{p.opLevel}</Tag>}
        </button>
      ))}
    </div>
  )
}
