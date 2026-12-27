import { describe, it, expect } from 'vitest'
import {
  cellAt,
  fromLegacy,
  isValidLayout,
  itemAt,
  moveItem,
  parseLayout,
  placeItem,
  resizeItem,
  sameLayout,
  serializeLayout,
  type GridItem,
} from './grid'

const at = (items: readonly GridItem[] | null, id: string) => items?.find((l) => l.i === id)

// Two tiles side by side across the top half, one across the bottom.
const BOARD: GridItem[] = [
  { i: 'a', x: 0, y: 0, w: 6, h: 6 },
  { i: 'b', x: 6, y: 0, w: 6, h: 6 },
  { i: 'c', x: 0, y: 6, w: 12, h: 6 },
]

describe('isValidLayout', () => {
  it('accepts a board that fills the grid', () => {
    expect(isValidLayout(BOARD)).toBe(true)
  })

  it('rejects overlap, overflow and a tile under the minimum', () => {
    expect(isValidLayout([BOARD[0], { i: 'x', x: 5, y: 0, w: 3, h: 3 }])).toBe(false)
    expect(isValidLayout([{ i: 'x', x: 10, y: 0, w: 3, h: 3 }])).toBe(false)
    expect(isValidLayout([{ i: 'x', x: 0, y: 0, w: 1, h: 3 }])).toBe(false)
  })
})

describe('moveItem', () => {
  it('moves into open space', () => {
    const items = [{ i: 'a', x: 0, y: 0, w: 3, h: 3 }]
    expect(at(moveItem(items, 'a', 4, 5), 'a')).toMatchObject({ x: 4, y: 5, w: 3, h: 3 })
  })

  it('keeps the tile inside the grid', () => {
    const items = [{ i: 'a', x: 0, y: 0, w: 3, h: 3 }]
    expect(at(moveItem(items, 'a', 11, 11), 'a')).toMatchObject({ x: 9, y: 9 })
  })

  it('trades places with the tile under the pointer', () => {
    const next = moveItem(BOARD, 'a', 2, 7, 'c')
    expect(at(next, 'a')).toMatchObject({ x: 0, y: 6, w: 12, h: 6 })
    expect(at(next, 'c')).toMatchObject({ x: 0, y: 0, w: 6, h: 6 })
    expect(isValidLayout(next!)).toBe(true)
  })

  it('refuses a move onto a tile it was not dropped on', () => {
    expect(moveItem(BOARD, 'a', 3, 0)).toBeNull()
  })
})

describe('moveItem order', () => {
  it('keeps the tiles in their order', () => {
    const items = [
      { i: 'a', x: 0, y: 0, w: 3, h: 3 },
      { i: 'b', x: 6, y: 6, w: 3, h: 3 },
    ]
    expect(moveItem(items, 'a', 3, 0)?.map((l) => l.i)).toEqual(['a', 'b'])
  })
})

describe('itemAt', () => {
  it('finds the tile that covers a cell', () => {
    expect(itemAt(BOARD, 5, 5)?.i).toBe('a')
    expect(itemAt(BOARD, 6, 5)?.i).toBe('b')
    expect(itemAt(BOARD, 11, 11)?.i).toBe('c')
  })

  it('finds nothing in open space', () => {
    expect(itemAt([{ i: 'a', x: 0, y: 0, w: 3, h: 3 }], 3, 0)).toBeUndefined()
  })
})

describe('sameLayout', () => {
  it('ignores the order of the tiles', () => {
    expect(sameLayout(BOARD, [...BOARD].reverse())).toBe(true)
  })

  it('tells a moved, a resized and a missing tile', () => {
    expect(sameLayout(BOARD, moveItem(BOARD, 'a', 2, 7, 'c')!)).toBe(false)
    expect(sameLayout(BOARD, resizeItem(BOARD, 'a', 8, 6)!)).toBe(false)
    expect(sameLayout(BOARD, BOARD.slice(1))).toBe(false)
  })
})

describe('resizeItem', () => {
  it('trims the neighbour to the right', () => {
    const next = resizeItem(BOARD, 'a', 8, 6)
    expect(at(next, 'a')).toMatchObject({ w: 8 })
    expect(at(next, 'b')).toMatchObject({ x: 8, w: 4 })
  })

  it('trims the neighbour below', () => {
    const next = resizeItem(BOARD, 'a', 6, 8)
    expect(at(next, 'a')).toMatchObject({ h: 8 })
    expect(at(next, 'c')).toMatchObject({ y: 8, h: 4 })
  })

  it('refuses when the neighbour would fall under the minimum', () => {
    expect(resizeItem(BOARD, 'a', 11, 6)).toBeNull()
  })

  it('never shrinks under the minimum', () => {
    expect(at(resizeItem(BOARD, 'a', 0, 0), 'a')).toMatchObject({ w: 2, h: 2 })
  })
})

describe('placeItem', () => {
  it('takes the default size in open space', () => {
    expect(at(placeItem([], 'n', 6, 6), 'n')).toMatchObject({ w: 3, h: 4 })
  })

  it('takes what is free when that is less', () => {
    const items: GridItem[] = [
      { i: 'a', x: 0, y: 0, w: 12, h: 10 },
      { i: 'b', x: 2, y: 10, w: 10, h: 2 },
    ]
    expect(at(placeItem(items, 'n', 0, 11), 'n')).toEqual({ i: 'n', x: 0, y: 10, w: 2, h: 2 })
  })

  it('halves the tile it is dropped on, on the pointer side', () => {
    const left = placeItem(BOARD, 'n', 1, 8)
    expect(at(left, 'n')).toMatchObject({ x: 0, y: 6, w: 6, h: 6 })
    expect(at(left, 'c')).toMatchObject({ x: 6, w: 6 })
    const right = placeItem(BOARD, 'n', 10, 8)
    expect(at(right, 'n')).toMatchObject({ x: 6, w: 6 })
    expect(at(right, 'c')).toMatchObject({ x: 0, w: 6 })
    expect(isValidLayout(right!)).toBe(true)
  })

  it('refuses a tile too small to halve, and a tile already placed', () => {
    const small: GridItem[] = [{ i: 'a', x: 0, y: 0, w: 3, h: 3 }]
    expect(placeItem(small, 'n', 1, 1)).toBeNull()
    expect(placeItem(BOARD, 'a', 1, 1)).toBeNull()
  })
})

describe('cellAt', () => {
  const box = { left: 100, top: 50, width: 1200, height: 600 }

  it('maps a point to its cell', () => {
    expect(cellAt(box, 100, 50)).toEqual({ x: 0, y: 0 })
    expect(cellAt(box, 1299, 649)).toEqual({ x: 11, y: 11 })
  })

  it('is null outside the grid', () => {
    expect(cellAt(box, 99, 60)).toBeNull()
  })
})

describe('stored layouts', () => {
  it('round-trips the current form', () => {
    expect(parseLayout(serializeLayout(BOARD))).toEqual(BOARD)
  })

  it('converts a six-column layout to fill twelve rows', () => {
    const legacy: GridItem[] = [
      { i: 'a', x: 0, y: 0, w: 3, h: 9 },
      { i: 'b', x: 3, y: 0, w: 3, h: 9 },
      { i: 'c', x: 0, y: 9, w: 6, h: 9 },
    ]
    expect(parseLayout(JSON.stringify(legacy))).toEqual(BOARD)
  })

  it('gives a legacy tile that scaling would crush the minimum height', () => {
    const tall: GridItem[] = [
      { i: 'a', x: 0, y: 0, w: 6, h: 60 },
      { i: 'b', x: 0, y: 60, w: 6, h: 2 },
    ]
    expect(fromLegacy(tall)).toEqual([
      { i: 'a', x: 0, y: 0, w: 12, h: 10 },
      { i: 'b', x: 0, y: 10, w: 12, h: 2 },
    ])
  })

  // Nine tiles in two columns, 40 rows tall: 4 rows scale to 1.2 (#922).
  it('converts a tall legacy layout with short tiles', () => {
    const column = (x: number, ids: string, heights: number[]) =>
      heights.map((h, n) => ({
        i: ids[n],
        x,
        y: heights.slice(0, n).reduce((sum, v) => sum + v, 0),
        w: 3,
        h,
      }))
    const next = fromLegacy([
      ...column(0, 'abcd', [16, 4, 7, 13]),
      ...column(3, 'efghi', [4, 4, 4, 4, 24]),
    ])
    expect(next).not.toBeNull()
    expect(isValidLayout(next!)).toBe(true)
    // Both columns still reach the last row, in their old order.
    expect(at(next, 'd')).toMatchObject({ x: 0, y: 9, h: 3 })
    expect(at(next, 'i')).toMatchObject({ x: 6, y: 8, h: 4 })
    expect(next!.map((l) => l.i).join('')).toBe('abcdefghi')
  })

  it('fits six legacy tiles above one another, and gives up on seven', () => {
    const stack = (n: number): GridItem[] =>
      Array.from({ length: n }, (_, i) => ({ i: `t${i}`, x: 0, y: i * 4, w: 6, h: 4 }))
    expect(fromLegacy(stack(6))?.map((l) => l.h)).toEqual([2, 2, 2, 2, 2, 2])
    expect(fromLegacy(stack(7))).toBeNull()
  })

  it('rejects junk, another grid size and an invalid layout', () => {
    expect(parseLayout('nope')).toBeNull()
    expect(parseLayout(JSON.stringify({ grid: 6, items: BOARD }))).toBeNull()
    expect(parseLayout(serializeLayout([BOARD[0], BOARD[0]]))).toBeNull()
  })
})
