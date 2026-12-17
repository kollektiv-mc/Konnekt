import type { TileProps } from '../../types'
import { useWorlds } from './useWorlds'
import { useWorldBackups } from './useWorldBackups'
import { WorldsFace } from './WorldsFace'
import { WorldsPage } from './WorldsPage'

export function WorldsTile({ serverId, maximized }: TileProps) {
  const worlds = useWorlds()
  const backups = useWorldBackups(serverId)

  if (maximized) return <WorldsPage worlds={worlds} backups={backups} />
  return <WorldsFace worlds={worlds.worlds} loading={worlds.loading} error={worlds.error} />
}
