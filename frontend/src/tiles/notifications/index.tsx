import type { TileProps } from '../../types'
import { NotificationsFace } from './NotificationsFace'
import { NotificationsPage } from './NotificationsPage'

export function NotificationsTile({ maximized }: TileProps) {
  return maximized ? <NotificationsPage /> : <NotificationsFace />
}
