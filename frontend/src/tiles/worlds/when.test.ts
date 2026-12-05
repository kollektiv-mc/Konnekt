import { describe, it, expect } from 'vitest'
import type { WorldSystem } from './useWorlds'
import { backupWhen, capitalise, dimensionLabel, dimensionShares } from './when'

const noon = new Date(2026, 11, 5, 12, 0).getTime()
const at = (daysBack: number, hour: number) => new Date(2026, 11, 5 - daysBack, hour, 5).getTime()

describe('backupWhen', () => {
  it('names today and yesterday with the time', () => {
    expect(backupWhen(at(0, 10), noon)).toMatch(/^Today 10.05/)
    expect(backupWhen(at(1, 22), noon)).toMatch(/^Yesterday 22.05/)
  })

  it('gives the weekday and date from two days back', () => {
    expect(backupWhen(at(2, 9), noon)).toMatch(/Thu.*3/)
  })

  it('reads a zero timestamp as none', () => {
    expect(backupWhen(0, noon)).toBe('—')
  })
})

describe('dimensionShares', () => {
  const world = {
    totalSize: 400,
    dimensions: [
      { kind: 'overworld', size: 300 },
      { kind: 'nether', size: 100 },
    ],
  } as unknown as WorldSystem

  it('divides each dimension by the world size', () => {
    expect(dimensionShares(world).map((d) => d.share)).toEqual([0.75, 0.25])
  })

  it('gives an empty world no bar', () => {
    expect(dimensionShares({ ...world, totalSize: 0 } as WorldSystem).map((d) => d.share)).toEqual([
      0, 0,
    ])
  })
})

it('labels the dimension kinds the way the game does', () => {
  expect(dimensionLabel('the_end')).toBe('The End')
  expect(dimensionLabel('custom')).toBe('custom')
  expect(capitalise('creative')).toBe('Creative')
})
