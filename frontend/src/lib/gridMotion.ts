/**
 * The pure half of `hooks/useGridMotion`: where a tile is drawn while a motion
 * is still playing, and the keyframes that take it from there to its slot.
 */

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** The translation in a computed `transform`: "none" or "matrix(a, b, c, d, e, f)". */
export function readTranslation(value: string): { x: number; y: number } {
  const m = /^matrix\(([^)]+)\)$/.exec(value)
  if (!m) return { x: 0, y: 0 }
  const parts = m[1].split(',').map(Number)
  return { x: parts[4] || 0, y: parts[5] || 0 }
}

export interface TileMotion {
  /** For the tile: it glides from where it is drawn to its slot. */
  move: Keyframe[] | null
  /** For the block behind the face: it grows or shrinks from its top-left corner. */
  block: Keyframe[] | null
  /** For the face: the part of it the growing block has not reached yet stays hidden. */
  face: Keyframe[] | null
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`
const near = (a: number, b: number) => Math.abs(a - b) < 0.5

/**
 * The keyframes that take a tile drawn at `from` to `to`. A part with nothing
 * to play is null.
 *
 * The face is laid out once, at its new size. A growing block uncovers it and
 * a shrinking block closes in around it, so no text is stretched and the
 * face is never laid out again on the way.
 */
export function tileMotion(from: Box, to: Box): TileMotion {
  const moved = !near(from.x, to.x) || !near(from.y, to.y)
  const sized = !near(from.w, to.w) || !near(from.h, to.h)
  const hidden = { r: Math.max(0, to.w - from.w), b: Math.max(0, to.h - from.h) }
  return {
    move: moved
      ? [
          { transform: `translate(${px(from.x - to.x)}, ${px(from.y - to.y)})` },
          { transform: 'none' },
        ]
      : null,
    block: sized
      ? [
          { width: px(from.w), height: px(from.h) },
          { width: px(to.w), height: px(to.h) },
        ]
      : null,
    face:
      hidden.r > 0 || hidden.b > 0
        ? [
            { clipPath: `inset(0 ${px(hidden.r)} ${px(hidden.b)} 0)` },
            { clipPath: 'inset(0 0 0 0)' },
          ]
        : null,
  }
}
