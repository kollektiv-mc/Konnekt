import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import { ModsFace } from './ModsFace'
import type { InstalledMod } from './useMods'

afterEach(cleanup)

const mod = (name: string, extra: Partial<InstalledMod> = {}) =>
  ({
    fileName: `${name}.jar`,
    displayName: name,
    enabled: true,
    versionNumber: '1.0',
    ...extra,
  }) as InstalledMod

const base = { serverId: 'a', updates: {}, loading: false, error: null, detecting: false }

describe('ModsFace', () => {
  it('shows three figures on a strip', () => {
    render(
      <TileShapeContext.Provider value="strip">
        <ModsFace {...base} kind="plugins" installed={[mod('a'), mod('b', { clientOnly: true })]} />
      </TileShapeContext.Provider>,
    )
    expect(screen.getByText('Plugins')).toBeTruthy()
    expect(screen.getByText('Client only')).toBeTruthy()
  })

  it('lists names with an Update chip on a card', () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300)
    const updates = { 'b.jar': { fileName: 'b.jar', updateAvailable: true } } as never
    render(
      <TileShapeContext.Provider value="card">
        <ModsFace {...base} updates={updates} kind="mods" installed={[mod('a'), mod('b')]} />
      </TileShapeContext.Provider>,
    )
    expect(screen.getByText('Update')).toBeTruthy()
    expect(screen.getByText('a')).toBeTruthy()
  })
})
