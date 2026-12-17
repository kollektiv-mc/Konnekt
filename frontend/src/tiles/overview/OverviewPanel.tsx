import { StatusBand } from './StatusBand'
import { PerformanceSection } from './PerformanceSection'
import { PlayersSection } from './PlayersSection'
import { WorldSection } from './WorldSection'
import { BackupsSection } from './BackupsSection'
import { SchedulesSection } from './SchedulesSection'

interface Props {
  serverId: string
}

/**
 * The maximized face of the Overview tile: how this server is doing, in one
 * screen.
 *
 * Six chosen sections rather than a roll-up of every tile's compact view. The
 * roll-up was built first (#211's own approach) and read as a second copy of
 * the canvas: it said what each tile says, in each tile's words, without
 * answering "how is this server doing" any faster than the canvas already did.
 * These six answer it: running state and figures, the four curves, who is on,
 * which world, whether backups are current, what is armed.
 *
 * The cost of that is the one architecture rule this tile bends: it reads
 * from five other tile folders (backups, performance, players, scheduler and
 * worlds), where `AGENTS.md` says tiles are self-contained. Overview is the
 * documented exception. It reads other tiles' hooks and helpers, never writes
 * through them, and never touches a tile's lazy half, which is why
 * `WorldSection` uses `useWorlds` rather than anything under `worlds/scene/`.
 *
 * Layout: the band and the charts are full width because a time series needs
 * the width and the status needs to be where the eye starts. The four panels
 * below are `auto-fit`, so they go 4 across, then 2x2, then a single column,
 * without a breakpoint anywhere. Slack height goes to the charts, the one
 * element that gets better with more of it; `min-h-56` is what stops `flex-1`
 * collapsing them when the page is short, and past that the page scrolls.
 */
export function OverviewPanel({ serverId }: Props) {
  return (
    <div className="flex h-full flex-col gap-1.5 overflow-y-auto">
      <StatusBand serverId={serverId} />
      <PerformanceSection serverId={serverId} className="min-h-56 flex-1" />
      <div className="grid shrink-0 auto-rows-[200px] grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-1.5">
        <PlayersSection serverId={serverId} />
        <WorldSection />
        <BackupsSection serverId={serverId} />
        <SchedulesSection serverId={serverId} />
      </div>
    </div>
  )
}
