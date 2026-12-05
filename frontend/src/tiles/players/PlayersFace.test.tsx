import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import { PlayersFace } from './PlayersFace'
import type { Player } from '../../types'
import type { TileShape } from '../../lib/tileShape'

vi.mock('../../../wailsjs/go/main/App')

afterEach(cleanup)

// jsdom has no layout, and FillList draws as many rows as its measured height holds.
vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)

const frogipogi = {
  name: 'frogipogi',
  uuid: 'uuid-frogipogi',
  online: true,
  ip: '198.51.100.7',
  opLevel: 0,
  primaryGroup: 'member',
} as Player

function renderFace(shape: TileShape, players: Player[] = [frogipogi], reachable = true) {
  return render(
    <TileShapeContext.Provider value={shape}>
      <PlayersFace players={players} reachable={reachable} serverId="srv1" onMutated={() => {}} />
    </TileShapeContext.Provider>,
  )
}

describe('PlayersFace', () => {
  it('draws only the heads on a Strip tile', () => {
    renderFace('strip')
    expect(screen.getByRole('img', { name: 'frogipogi' })).toBeTruthy()
    expect(screen.queryByText('Kick')).toBeNull()
  })

  it('asks for a reason before a kick from a Wide row', () => {
    renderFace('wide')
    fireEvent.click(screen.getByRole('button', { name: 'Kick' }))
    expect(screen.getByRole('dialog', { name: 'Kick frogipogi' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Confirm kick' })).toBeTruthy()
  })

  it('says unreachable when the roster fetch failed', () => {
    renderFace('card', [], false)
    expect(screen.getByText('Server unreachable')).toBeTruthy()
  })
})
