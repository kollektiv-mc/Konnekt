import { KickPlayer, BanPlayer } from '../../../wailsjs/go/main/App'
import { errMsg, hasWailsBridge } from '../../lib/ipc'
import { showToast } from '../../lib/toast'

export type ModerationAction = 'kick' | 'ban'

/**
 * Runs one change to a player or a list, and shows why when the server refused
 * it: the control keeps its old state, which alone would read as a dead click.
 * Returns whether it went through. With no bridge the binding throws before a
 * promise exists, so it is not called at all (see lib/ipc.ts, #185).
 */
export async function change(failure: string, call: () => Promise<void>): Promise<boolean> {
  if (!hasWailsBridge()) return false
  try {
    await call()
    return true
  } catch (e) {
    showToast({
      key: 'players:change',
      category: 'errors',
      tone: 'error',
      title: failure,
      text: errMsg(e),
    })
    return false
  }
}

export function moderate(
  serverId: string,
  action: ModerationAction,
  name: string,
  reason: string,
): Promise<boolean> {
  return action === 'kick'
    ? change('Kick failed', () => KickPlayer(serverId, name, reason))
    : change('Ban failed', () => BanPlayer(serverId, name, reason))
}
