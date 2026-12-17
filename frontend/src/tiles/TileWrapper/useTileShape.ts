import { createContext, useContext } from 'react'
import type { TileShape } from '../../lib/tileShape'

/** Null until the tile has been measured; a face is not rendered before that. */
export const TileShapeContext = createContext<TileShape | null>(null)

/**
 * The shape of the tile a face is rendered in. Only a dashboard face calls
 * this; a maximized page has no shape.
 */
export function useTileShape(): TileShape {
  const shape = useContext(TileShapeContext)
  if (!shape) throw new Error('useTileShape outside a dashboard tile')
  return shape
}
