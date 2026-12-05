import type { TileProps } from '../../types'
import { Vitals } from './Vitals'
import { OverviewPanel } from './OverviewPanel'

/**
 * Two different jobs at two sizes.
 *
 * The face is the server's vitals (`Vitals`), drawn per shape. The maximized
 * page is a roll-up of six chosen sections (`OverviewPanel`): the state of the
 * whole server now, as against the Performance tile's one process over time.
 * #211 is the record of why the tile could not simply be made maximizable as
 * it stood.
 *
 * The split is what keeps the roll-up affordable. Every section fetches on
 * mount, so hanging them off `maximized` means they cost nothing until the
 * user asks for the page, rather than firing a burst of Go calls whenever
 * Overview happens to sit on the canvas (`lib/constants.ts`'s `ALL_TILE_IDS`).
 *
 * `serverId` reaches the sections through the panel; the face reads the shared
 * store, hydrated once in App by `hooks/useServerStatus.ts`, and the stats
 * history for its CPU figure and chart.
 */
export function OverviewTile({ serverId, maximized }: TileProps) {
  return maximized ? <OverviewPanel serverId={serverId} /> : <Vitals serverId={serverId} />
}
