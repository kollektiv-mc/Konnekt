import { useState } from 'react'
import type { Player } from '../../types'

const BOX = { 18: 'size-4.5 text-xs', 28: 'size-7 text-base', 48: 'size-12 text-xl' } as const

/** The head from the player's skin, or their initial where the skin service does not answer. */
export function PlayerAvatar({ player, size }: { player: Player; size: keyof typeof BOX }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span
        className={`bg-active-surface text-text-muted flex shrink-0 items-center justify-center ${BOX[size]}`}
      >
        {player.name[0]?.toUpperCase()}
      </span>
    )
  }
  return (
    <img
      src={`https://mc-heads.net/avatar/${player.uuid || player.name}/${size}`}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 ${BOX[size]}`}
      onError={() => setFailed(true)}
    />
  )
}
