import type { TileProps } from '../../types'
import { PlayerRoster } from './PlayerRoster'
import { PlayersFace } from './PlayersFace'
import { usePlayers } from './usePlayers'

export function PlayersTile({ serverId, maximized }: TileProps) {
  const { players, reachable, refresh } = usePlayers(serverId)

  if (maximized) {
    return (
      <PlayerRoster
        players={players}
        reachable={reachable}
        serverId={serverId}
        onMutated={refresh}
      />
    )
  }
  return (
    <PlayersFace players={players} reachable={reachable} serverId={serverId} onMutated={refresh} />
  )
}
