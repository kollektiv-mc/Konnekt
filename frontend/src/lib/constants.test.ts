import { describe, it, expect } from 'vitest'
import { DEFAULT_LAYOUT_PRESETS } from './constants'
import { TILE_REGISTRY } from '../tiles/registry'
import { GRID_COLS, GRID_ROWS, parseLayout } from './grid'

const KNOWN_IDS = new Set(TILE_REGISTRY.map((t) => t.id))
const CRUCIAL = ['console', 'quick-commands', 'stats', 'performance', 'players']

const items = (name: string) =>
  parseLayout(DEFAULT_LAYOUT_PRESETS.find((p) => p.name === name)!.layout)!
const ids = (name: string) => items(name).map((l) => l.i)

describe('DEFAULT_LAYOUT_PRESETS', () => {
  for (const preset of DEFAULT_LAYOUT_PRESETS) {
    describe(preset.name, () => {
      // parseLayout refuses overlap, overflow and a tile under the minimum.
      it('is a valid layout of known tiles', () => {
        const layout = parseLayout(preset.layout)
        expect(layout).not.toBeNull()
        for (const item of layout!) expect(KNOWN_IDS.has(item.i)).toBe(true)
        expect(new Set(layout!.map((l) => l.i)).size).toBe(layout!.length)
      })

      it('fills the window', () => {
        const area = items(preset.name).reduce((sum, l) => sum + l.w * l.h, 0)
        expect(area).toBe(GRID_COLS * GRID_ROWS)
      })
    })
  }

  it('Default and Compact place every registered tile', () => {
    for (const name of ['Default', 'Compact']) {
      expect(new Set(ids(name))).toEqual(KNOWN_IDS)
    }
  })

  it('Essentials holds the crucial tiles and nothing else', () => {
    expect(new Set(ids('Essentials'))).toEqual(new Set([...CRUCIAL, 'notifications']))
  })

  it('Console Focus gives the console most of the board', () => {
    const log = items('Console Focus').find((l) => l.i === 'console')!
    expect(log.w * log.h).toBeGreaterThan((GRID_COLS * GRID_ROWS) / 2)
    expect(ids('Console Focus').length).toBeLessThan(KNOWN_IDS.size / 2)
  })
})
