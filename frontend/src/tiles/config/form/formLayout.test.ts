import { describe, it, expect } from 'vitest'
import type { ConfigField } from './inferType'
import { snapshot, splitColumns } from './formLayout'

const leaf = (k: string, value: unknown = 1): ConfigField => ({
  path: [k],
  label: k,
  type: 'number',
  value,
})
const section = (k: string, n: number): ConfigField => ({
  path: [k],
  label: k,
  type: 'section',
  value: null,
  children: Array.from({ length: n }, (_, i) => leaf(`${k}${i}`)),
})

describe('splitColumns', () => {
  it('puts the first sections left until half the rows are there', () => {
    const [left, right] = splitColumns([
      section('a', 4),
      section('b', 3),
      section('c', 3),
      section('d', 2),
    ])
    expect(left.map((f) => f.label)).toEqual(['a', 'b'])
    expect(right.map((f) => f.label)).toEqual(['c', 'd'])
  })
})

describe('snapshot', () => {
  it('keys leaf values by path through sections', () => {
    const map = snapshot([section('s', 2)])
    expect(map.get(JSON.stringify(['s0']))).toBe('1')
    expect(map.size).toBe(2)
  })
})
