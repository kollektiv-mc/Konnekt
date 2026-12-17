import { describe, it, expect } from 'vitest'
import { countChanges } from './countChanges'

describe('countChanges', () => {
  it('counts a changed value once', () => {
    expect(countChanges('a=1\nb=2', 'a=1\nb=3')).toBe(1)
  })

  it('counts added and removed lines', () => {
    expect(countChanges('a=1', 'a=1\nb=2\nc=3')).toBe(2)
  })

  it('is 0 for equal text and 1 for a reordering', () => {
    expect(countChanges('a\nb', 'a\nb')).toBe(0)
    expect(countChanges('a\nb', 'b\na')).toBe(1)
  })
})
