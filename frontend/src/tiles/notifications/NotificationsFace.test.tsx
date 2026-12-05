import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { useNotificationsStore } from '../../stores/useNotificationsStore'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import { NotificationsFace } from './NotificationsFace'
import type { TileShape } from '../../lib/tileShape'

afterEach(cleanup)

// jsdom has no layout, and FillList draws as many rows as its measured height holds.
vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)

beforeEach(() => {
  const s = useNotificationsStore.getState()
  s.clear()
  s.push('join', 'Matzzz__ joined the game')
  s.push('error', 'Run failed')
})

function renderFace(shape: TileShape) {
  return render(
    <TileShapeContext.Provider value={shape}>
      <NotificationsFace />
    </TileShapeContext.Provider>,
  )
}

describe('NotificationsFace', () => {
  it('shows the kind chip on a Wide tile only', () => {
    renderFace('card')
    expect(screen.queryByText('Error')).toBeNull()
    cleanup()
    renderFace('wide')
    expect(screen.getByText('Error')).toBeTruthy()
  })

  it('says so when there is nothing to show', () => {
    useNotificationsStore.getState().clear()
    renderFace('card')
    expect(screen.getByText('No notifications yet')).toBeTruthy()
  })
})
