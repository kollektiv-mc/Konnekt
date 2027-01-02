import { useServerConfigStore } from '../stores/useServerConfigStore'

/** The server's name; its id when no config names it, and '' without an id. */
export function serverLabel(serverID?: string): string {
  if (!serverID) return ''
  const cfg = useServerConfigStore.getState().configs.find((c) => c.id === serverID)
  return cfg?.name || serverID
}

/** A notification's title with the server it is about: "Server crashed: Creative". */
export function titled(title: string, serverID?: string): string {
  const name = serverLabel(serverID)
  return name ? `${title}: ${name}` : title
}
