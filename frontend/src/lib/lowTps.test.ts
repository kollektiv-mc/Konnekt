import { describe, expect, it } from 'vitest'
import { createLowTpsWatch } from './lowTps'

/** The indexes of the snapshots that warn, one snapshot every 10 seconds. */
function warnings(tps: number[], watch = createLowTpsWatch()): number[] {
  return tps.flatMap((t, i) => (watch({ tps: t, timestamp: i * 10_000 }) ? [i] : []))
}

describe('createLowTpsWatch', () => {
  it('stays quiet for a dip shorter than 30 seconds', () => {
    expect(warnings([20, 6, 9, 12, 20, 20])).toEqual([])
  })

  it('warns once when TPS has been low for 30 seconds', () => {
    expect(warnings([20, 12, 11, 12, 13, 12, 12, 12, 12])).toEqual([4])
  })

  it('does not warn again until TPS has been back for 30 seconds', () => {
    const low = [12, 12, 12, 12]
    expect(warnings([...low, 20, 20, ...low])).toEqual([3])
    expect(warnings([...low, 20, 20, 20, 20, ...low])).toEqual([3, 11])
  })

  it('counts 30 seconds when the snapshots land slightly early', () => {
    const watch = createLowTpsWatch()
    const at = [392, 10_399, 20_391, 30_390]
    expect(at.map((timestamp) => watch({ tps: 12, timestamp }))).toEqual([
      false,
      false,
      false,
      true,
    ])
  })

  it('does not take an unmeasured TPS for a low one', () => {
    expect(warnings([-1, -1, -1, -1, -1])).toEqual([])
    expect(warnings([0, 0, 0, 0, 0])).toEqual([])
  })

  it('starts over after a hole in the snapshots', () => {
    const watch = createLowTpsWatch()
    watch({ tps: 12, timestamp: 0 })
    expect(watch({ tps: 12, timestamp: 600_000 })).toBe(false)
  })

  it('watches each server on its own', () => {
    const watch = createLowTpsWatch()
    const seen = [0, 1, 2, 3].map((i) => [
      watch({ tps: 12, timestamp: i * 10_000, serverID: 'a' }),
      watch({ tps: 20, timestamp: i * 10_000, serverID: 'b' }),
    ])
    expect(seen).toEqual([
      [false, false],
      [false, false],
      [false, false],
      [true, false],
    ])
  })
})
