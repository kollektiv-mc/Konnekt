import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import { WorldsFace } from './WorldsFace'
import type { WorldSystem } from './useWorlds'
import type { TileShape } from '../../lib/tileShape'

afterEach(cleanup)

// jsdom has no layout, and FillList draws as many rows as its measured height holds.
const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get')

const world = (name: string, active = false): WorldSystem =>
  ({
    name,
    active,
    totalSize: 4 * 1024 ** 3,
    modified: Date.now(),
    dimensions: [{ kind: 'overworld', path: '', size: 4 * 1024 ** 3, modified: 0 }],
    meta: { found: true, difficulty: 'normal', seed: '42', spawnX: 1, spawnY: 2, spawnZ: 3 },
  }) as unknown as WorldSystem

function renderFace(shape: TileShape, worlds: WorldSystem[], error: string | null = null) {
  return render(
    <TileShapeContext.Provider value={shape}>
      <WorldsFace worlds={worlds} loading={false} error={error} />
    </TileShapeContext.Provider>,
  )
}

describe('WorldsFace', () => {
  it('draws the active world as figures on a Strip tile', () => {
    height.mockReturnValue(400)
    renderFace('strip', [world('Overworld', true), world('Nether')])
    expect(screen.getByText('Active')).toBeTruthy()
    expect(screen.getByText('Normal')).toBeTruthy()
    expect(screen.queryByText('Nether')).toBeNull()
  })

  it('lists the worlds on a Card tile and counts those that do not fit', () => {
    height.mockReturnValue(72)
    renderFace('card', [world('A', true), world('B'), world('C')])
    expect(screen.getByText('A')).toBeTruthy()
    expect(screen.queryByText('C')).toBeNull()
    expect(screen.getByText('2 more')).toBeTruthy()
  })

  it('shows the active world beside the list on a Wide tile', () => {
    height.mockReturnValue(400)
    renderFace('wide', [world('Overworld', true)])
    expect(screen.getAllByText('Overworld')).toHaveLength(3)
    expect(screen.getByText('Seed')).toBeTruthy()
  })

  it('says why there is nothing to list', () => {
    renderFace('card', [], 'boom')
    expect(screen.getByText('boom')).toBeTruthy()
  })
})
