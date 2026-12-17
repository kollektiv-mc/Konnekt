import type { WorldSystem } from './useWorlds'
import { fmtBytes } from '../../lib/format'
import { dimensionLabel, dimensionShares } from './when'

/**
 * One bar per dimension of a world, as long as its share of the world's size.
 * The page's inspector draws the name in white; the dashboard face draws it muted.
 */
export function DimensionBars({
  world,
  variant,
}: {
  world: WorldSystem
  variant: 'page' | 'face'
}) {
  const face = variant === 'face'
  return (
    <div className={`flex flex-col ${face ? 'gap-3' : 'gap-2'}`}>
      {dimensionShares(world).map((d) => (
        <div key={d.kind} className="flex flex-col gap-1.5">
          <div className="flex justify-between gap-3">
            <span className={face ? 'text-text-muted' : ''}>{dimensionLabel(d.kind)}</span>
            <span className={face ? '' : 'text-text-secondary'}>{fmtBytes(d.size)}</span>
          </div>
          <div className="bg-active-surface h-1">
            <div
              className="bg-text-secondary h-1"
              // eslint-disable-next-line no-restricted-syntax -- the bar's length is the dimension's share of the world
              style={{ width: `${d.share * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
