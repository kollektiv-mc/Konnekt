import { describe, it, expect } from 'vitest'
import { growthSlots } from './growth'

describe('growthSlots', () => {
  it('puts the newest last and leaves the early slots empty', () => {
    const slots = growthSlots([30, 20, 10], 5)
    expect(slots.map((s) => s?.size ?? null)).toEqual([null, null, 10, 20, 30])
  })

  it('scales between the smallest and the largest shown', () => {
    const slots = growthSlots([30, 20, 10], 3)
    expect(slots.map((s) => s?.norm)).toEqual([0, 0.5, 1])
  })

  it('gives equal sizes the full scale and keeps only the newest', () => {
    expect(growthSlots([5, 5], 2).map((s) => s?.norm)).toEqual([1, 1])
    expect(growthSlots([3, 2, 1], 2).map((s) => s?.size)).toEqual([2, 3])
  })

  it('is all empty with no backups', () => {
    expect(growthSlots([], 3)).toEqual([null, null, null])
  })
})
