import { describe, it, expect } from 'vitest'
import { tileShape } from './tileShape'

// Sizes from the boards: a column is 114px and a row 65px at 1440 by 900,
// with 6px between them.
describe('tileShape', () => {
  it.each([
    [233, 136, 'strip'],
    [711, 136, 'strip'],
    [233, 350, 'column'],
    [233, 562, 'column'],
    [352, 208, 'card'],
    [472, 350, 'card'],
    [352, 491, 'tall'],
    [711, 350, 'wide'],
    [950, 562, 'wide'],
  ] as const)('%i by %i is a %s', (w, h, shape) => {
    expect(tileShape(w, h)).toBe(shape)
  })
})
