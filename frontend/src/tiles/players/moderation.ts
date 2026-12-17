import { KickPlayer, BanPlayer } from '../../../wailsjs/go/main/App'
import { hasWailsBridge } from '../../lib/ipc'

export type ModerationAction = 'kick' | 'ban'

/**
 * Sends a kick or a ban. A write, so `hasWailsBridge()` rather than the
 * `.catch()` alone (see lib/ipc.ts): with no bridge the binding throws before a
 * promise exists, which rejected the caller's own promise with nobody to catch
 * it (#185).
 */
export async function moderate(
  serverId: string,
  action: ModerationAction,
  name: string,
  reason: string,
): Promise<void> {
  if (!hasWailsBridge()) return
  const fn = action === 'kick' ? KickPlayer : BanPlayer
  await fn(serverId, name, reason).catch(console.error)
}
