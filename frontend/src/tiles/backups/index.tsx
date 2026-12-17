import type { TileProps } from '../../types'
import { BackupsFace } from './BackupsFace'
import { BackupsPage } from './BackupsPage'

export function BackupsTile({ serverId, maximized }: TileProps) {
  return maximized ? <BackupsPage serverId={serverId} /> : <BackupsFace serverId={serverId} />
}
