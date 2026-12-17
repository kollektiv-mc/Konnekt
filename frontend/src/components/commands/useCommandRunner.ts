import { useCallback, useEffect, useState } from 'react'
import { SendCommand } from '../../../wailsjs/go/main/App'
import { hasWailsBridge } from '../../lib/ipc'
import { useCommandsStore, type CommandButton } from '../../stores/useCommandsStore'
import { useLifecycle } from './useLifecycle'

export type CommandRunner = ReturnType<typeof useCommandRunner>

/**
 * What every surface that fires the server's command buttons shares: the
 * list, the dispatch by kind, the power actions and the kick/ban dialog.
 * The compact grid, the console's commands panel and the library differ only
 * in how they draw it.
 */
export function useCommandRunner(serverId: string) {
  const items = useCommandsStore((s) => s.items)
  const hydrate = useCommandsStore((s) => s.hydrate)
  const [modal, setModal] = useState<'kick' | 'ban' | null>(null)
  const lifecycle = useLifecycle(serverId)

  useEffect(() => {
    // Idempotent in the store, which is what lets this run from every mount
    // (both copies of the tile plus the console's panel) without racing.
    void hydrate()
  }, [hydrate])

  const send = useCallback(
    (cmd: string) => {
      // A write, so `hasWailsBridge()` rather than the `.catch()` alone (see
      // lib/ipc.ts): with no bridge the binding throws inside the click
      // handler before a promise exists (#185).
      if (hasWailsBridge()) SendCommand(serverId, cmd).catch(console.error)
    },
    [serverId],
  )

  const run = useCallback(
    (item: CommandButton) => {
      if (item.kind === 'special') setModal(item.value as 'kick' | 'ban')
      else if (item.kind === 'lifecycle') lifecycle.request(item.value)
      else send(item.value)
    },
    [lifecycle, send],
  )

  /** A lifecycle button is locked while a power action runs; force stop never is. */
  const locked = useCallback(
    (item: CommandButton) =>
      item.kind === 'lifecycle' && item.value !== 'force-stop' && lifecycle.busy !== null,
    [lifecycle.busy],
  )

  return { items, lifecycle, modal, setModal, send, run, locked }
}
