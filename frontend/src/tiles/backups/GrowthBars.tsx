import { dayLabel, gbLabel } from './format'
import { growthSlots } from './growth'
import type { Backup } from './useBackups'

/** Seven slots, fixed: a bar keeps its place and width as backups arrive. */
const SLOTS = 7
const MIN_BAR_PX = 28
const BAR_RANGE_PX = 28

/** The sizes of the newest backups, growing to the right; slots with no backup are dotted. `backups` is newest first. */
export function GrowthBars({ backups }: { backups: Backup[] }) {
  const slots = growthSlots(
    backups.map((b) => b.sizeBytes),
    SLOTS,
  )
  // `growthSlots` pads at the start, so the backups line up from the end.
  const backupAt = (i: number) => backups[slots.length - 1 - i]
  const last = slots.length - 1

  return (
    <div
      role="img"
      aria-label={`Size of the newest ${SLOTS} backups`}
      className="flex min-w-90 flex-1 flex-col gap-2 px-3 py-4"
    >
      <div className="flex min-h-[90px] flex-1 items-end gap-1.5">
        {slots.map((slot, i) => (
          <div key={i} className="flex flex-1 flex-col gap-1.5">
            <span className={`text-center ${i === last ? 'text-text-primary' : 'text-text-muted'}`}>
              {slot ? gbLabel(slot.size, 1) : ''}
            </span>
            {slot ? (
              <span
                className={i === last ? 'bg-accent' : 'bg-active-surface'}
                // eslint-disable-next-line no-restricted-syntax -- the bar height is its size against the others, a computed value
                style={{ height: MIN_BAR_PX + BAR_RANGE_PX * slot.norm }}
              />
            ) : (
              <span className="border-border-hover h-7 border border-dashed" />
            )}
          </div>
        ))}
      </div>
      <div className="text-text-muted flex gap-1.5">
        {slots.map((slot, i) => (
          <span key={i} className="flex-1 text-center">
            {slot ? dayLabel(backupAt(i).createdAt) : ''}
          </span>
        ))}
      </div>
    </div>
  )
}
