/**
 * The shape of a tile on the dashboard, from its own size in pixels
 * (docs/design/app/tile-sizes/Main.dc.html). A tile picks its face by this, so
 * a smaller window steps faces down by itself and no face is tied to a grid
 * span. Height adds rows; width adds detail to each row.
 */
export type TileShape = 'strip' | 'column' | 'card' | 'tall' | 'wide'

/** Under this width a tile is Narrow: two columns at 1440 by 900. */
const NARROW_BELOW = 300
/** Over this width a tile is Wide: six columns and more. */
const WIDE_ABOVE = 680
/** Under this height a tile is Short: two rows. */
const SHORT_BELOW = 200
/** Over this height a tile is Tall: seven rows and more. */
const TALL_ABOVE = 440

export function tileShape(width: number, height: number): TileShape {
  if (height < SHORT_BELOW) return 'strip'
  if (width < NARROW_BELOW) return 'column'
  if (width > WIDE_ABOVE) return 'wide'
  return height > TALL_ABOVE ? 'tall' : 'card'
}
