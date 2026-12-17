export interface GrowthSlot {
  size: number
  /** 0 for the smallest of the slots that hold a backup, 1 for the largest. */
  norm: number
}

/**
 * The newest `slots` backups as growth bars, oldest first, with the slots that
 * have no backup yet empty at the start. The slot count is fixed, so a bar
 * keeps its place and width as backups arrive.
 *
 * `sizes` is newest first, the order the backend lists them in.
 */
export function growthSlots(sizes: number[], slots: number): (GrowthSlot | null)[] {
  const shown = sizes.slice(0, slots).reverse()
  const min = Math.min(...shown)
  const max = Math.max(...shown)
  const filled = shown.map((size) => ({ size, norm: max === min ? 1 : (size - min) / (max - min) }))
  return [...Array<null>(slots - filled.length).fill(null), ...filled]
}
