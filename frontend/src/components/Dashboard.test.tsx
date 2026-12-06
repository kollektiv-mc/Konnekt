import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'
import * as App from '../../wailsjs/go/main/App'
import { Dashboard } from './Dashboard'
import { useLayoutStore } from '../stores/useLayoutStore'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useUiStore } from '../stores/useUiStore'
import { serializeLayout, type GridItem } from '../lib/grid'

vi.mock('../../wailsjs/go/main/App')

// Two stand-in tiles: the real faces pull in every tile of the app.
vi.mock('../tiles/registry', () => {
  const face = ({ serverId, maximized }: { serverId: string; maximized?: boolean }) => (
    <p>{`${maximized ? 'page' : 'face'} for ${serverId}`}</p>
  )
  return {
    TILE_REGISTRY: [
      { id: 'console', label: 'Console', component: face },
      { id: 'stats', label: 'Overview', component: face },
    ],
  }
})

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const CONSOLE: GridItem = { i: 'console', x: 0, y: 0, w: 4, h: 4 }
const STATS: GridItem = { i: 'stats', x: 4, y: 0, w: 4, h: 4 }
const LAYOUT = serializeLayout([CONSOLE, STATS])
const ui = () => useUiStore.getState()

async function renderDashboard() {
  render(<Dashboard />)
  await screen.findByRole('heading', { name: 'Console' })
}

describe('Dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(App.GetLayoutPresets).mockResolvedValue([{ name: 'Test', layout: LAYOUT }])
    vi.mocked(App.GetActiveLayout).mockResolvedValue(LAYOUT)
    vi.mocked(App.SaveActiveLayout).mockResolvedValue(undefined)
    vi.mocked(App.SaveActiveTiles).mockResolvedValue(undefined)
    useLayoutStore.setState({ presets: [], currentLayout: [], activePresetName: 'Default' })
    useServerConfigStore.setState({ configs: [], activeId: 'alpha' })
    useUiStore.setState({
      layoutEditing: false,
      maximizeRequest: null,
      maximizedTileId: null,
      closeRequest: 0,
      closeGuard: null,
      draggingTileId: null,
      serverManagerOpen: false,
      serverManagerSelection: '',
    })
  })

  it('places each tile on the grid lines its layout gives', async () => {
    await renderDashboard()
    const stats = screen.getByRole('heading', { name: 'Overview' }).closest('[data-tile-id]')
    expect((stats as HTMLElement).style.gridColumn).toBe('5 / span 4')
    expect((stats as HTMLElement).style.gridRow).toBe('1 / span 4')
    expect(screen.getAllByText('face for alpha')).toHaveLength(2)
  })

  it('blanks the tiles while a server is being added, not while one is edited', async () => {
    await renderDashboard()
    const tile = () => screen.getByRole('heading', { name: 'Console' }).closest('[inert]')

    act(() => ui().openServerManager('new'))
    expect(tile()).not.toBeNull()

    act(() => ui().openServerManager('alpha'))
    expect(tile()).toBeNull()
  })

  it('keeps the tiles blank under a page until the page is back over them', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Console' }))
    await screen.findByText('page for alpha')
    // The heading's header sits directly in the tile's panel.
    const panel = () =>
      screen.getByRole('heading', { name: 'Overview' }).parentElement!.parentElement!

    act(() => ui().openServerManager('new'))
    expect(panel().hasAttribute('inert')).toBe(true)

    act(() => ui().closeServerManager())
    expect(panel().hasAttribute('inert')).toBe(true)
    await waitFor(() => expect(panel().hasAttribute('inert')).toBe(false))
  })

  it('opens a tile as a page from its header and closes it on Escape', async () => {
    await renderDashboard()

    fireEvent.click(screen.getByRole('button', { name: 'Console' }))
    expect(await screen.findByText('page for alpha')).toBeTruthy()
    expect(ui().maximizedTileId).toBe('console')

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByText('page for alpha')).toBeNull())
    expect(ui().maximizedTileId).toBeNull()
  })

  it('steps out of a page inside the page before closing the tile', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Console' }))
    await screen.findByText('page for alpha')
    const close = vi.fn()
    act(() => ui().setInnerPage({ label: 'graph', close }))

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(close).toHaveBeenCalledTimes(1)
    expect(ui().maximizedTileId).toBe('console')
    act(() => ui().setInnerPage(null))
  })

  it('opens the tile a request from the menu names', async () => {
    await renderDashboard()
    act(() => ui().requestMaximize('stats', null))
    expect(await screen.findByText('page for alpha')).toBeTruthy()
    expect(ui().maximizedTileId).toBe('stats')
  })

  it('fades straight to another tile, keeping the page it leaves until then', async () => {
    await renderDashboard()
    act(() => ui().requestMaximize('console', null))
    await screen.findByText('page for alpha')

    act(() => ui().requestMaximize('stats', null))

    expect(ui().maximizedTileId).toBe('stats')
    expect(screen.getAllByText('page for alpha')).toHaveLength(2)
    await waitFor(() => expect(screen.getAllByText('page for alpha')).toHaveLength(1))
  })

  it('stays on the page when its guard holds a switch', async () => {
    await renderDashboard()
    act(() => ui().requestMaximize('console', null))
    await screen.findByText('page for alpha')
    act(() => ui().setCloseGuard(() => true))

    act(() => ui().requestMaximize('stats', null))

    expect(ui().maximizedTileId).toBe('console')
    expect(screen.getAllByText('page for alpha')).toHaveLength(1)
  })

  it('keeps the page open while a close guard holds the close', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Console' }))
    await screen.findByText('page for alpha')
    const guard = vi.fn(() => true)
    act(() => ui().setCloseGuard(guard))

    fireEvent.keyDown(window, { key: 'Escape' })
    await new Promise((r) => setTimeout(r, 200))

    expect(guard).toHaveBeenCalledTimes(1)
    expect(screen.getByText('page for alpha')).toBeTruthy()
  })

  it('closes the page when the guard lets the close through', async () => {
    await renderDashboard()
    fireEvent.click(screen.getByRole('button', { name: 'Console' }))
    await screen.findByText('page for alpha')
    act(() => ui().setCloseGuard(() => false))

    act(() => ui().requestCloseMaximize())

    await waitFor(() => expect(screen.queryByText('page for alpha')).toBeNull())
  })

  it('shows no editing marks outside layout editing', async () => {
    await renderDashboard()
    expect(screen.queryByRole('button', { name: 'Remove Console' })).toBeNull()
    expect(screen.queryByRole('separator', { name: 'Resize Console' })).toBeNull()
  })

  describe('layout editing', () => {
    beforeEach(() => useUiStore.setState({ layoutEditing: true }))

    it('shows the remove and resize marks and no header button', async () => {
      await renderDashboard()
      screen.getByRole('button', { name: 'Remove Console' })
      screen.getByRole('separator', { name: 'Resize Console' })
      expect(screen.queryByRole('button', { name: 'Console' })).toBeNull()
    })

    it('removes a tile from the layout and saves it', async () => {
      await renderDashboard()

      fireEvent.click(screen.getByRole('button', { name: 'Remove Console' }))

      expect(screen.queryByRole('heading', { name: 'Console' })).toBeNull()
      expect(useLayoutStore.getState().currentLayout.map((l) => l.i)).toEqual(['stats'])
      expect(App.SaveActiveTiles).toHaveBeenCalledWith(['stats'])
    })

    it('resizes a tile from its corner and saves the result', async () => {
      // 1200 by 600 of cells inside the grid's 6px edge padding.
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 1212, 606),
      )
      await renderDashboard()

      fireEvent.mouseDown(screen.getByRole('separator', { name: 'Resize Console' }), {
        button: 0,
      })
      fireEvent.mouseMove(window, { clientX: 6 + 300, clientY: 150 })
      fireEvent.mouseUp(window)

      const console = useLayoutStore.getState().currentLayout.find((l) => l.i === 'console')
      expect(console).toMatchObject({ w: 3, h: 3 })
      expect(App.SaveActiveLayout).toHaveBeenCalled()
    })

    // The header of a tile, which is its drag handle while the layout is edited.
    const handle = (name: string) => screen.getByRole('heading', { name }).parentElement!
    const placeOf = (id: string) => {
      const { x, y, w, h } = useLayoutStore.getState().currentLayout.find((l) => l.i === id)!
      return { x, y, w, h }
    }

    it('trades a carried tile with the tile under the pointer', async () => {
      // Cells of 100 by 50 inside the grid's 6px edge padding.
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 1212, 606),
      )
      await renderDashboard()

      fireEvent.mouseDown(handle('Console'), { button: 0, clientX: 20, clientY: 10 })
      fireEvent.mouseMove(window, { clientX: 6 + 450, clientY: 60 })

      // Its slot shows where it would land: its own place while the pointer
      // is only passing, the other tile's once it has rested there.
      const slot = () => document.querySelector('[data-grid-item="slot"]')?.getAttribute('style')
      expect(slot()).toContain('grid-column: 1 / span 4')
      await waitFor(() => expect(slot()).toContain('grid-column: 5 / span 4'))
      const carried = screen.getByRole('heading', { name: 'Console' }).closest('[data-tile-id]')
      expect(carried?.getAttribute('style')).toContain('grid-column: 5 / span 4')
      expect(App.SaveActiveLayout).not.toHaveBeenCalled()

      fireEvent.mouseUp(window)

      expect(placeOf('console')).toEqual({ x: 4, y: 0, w: 4, h: 4 })
      expect(placeOf('stats')).toEqual({ x: 0, y: 0, w: 4, h: 4 })
      expect(document.querySelector('[data-grid-item="slot"]')).toBeNull()
      expect(App.SaveActiveLayout).toHaveBeenCalledTimes(1)
    })

    it('trades with the tile a carried tile is let go on at once', async () => {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 1212, 606),
      )
      await renderDashboard()

      fireEvent.mouseDown(handle('Console'), { button: 0, clientX: 20, clientY: 10 })
      fireEvent.mouseMove(window, { clientX: 6 + 450, clientY: 60 })
      fireEvent.mouseUp(window)

      expect(placeOf('console')).toEqual({ x: 4, y: 0, w: 4, h: 4 })
      expect(placeOf('stats')).toEqual({ x: 0, y: 0, w: 4, h: 4 })
    })

    it('puts a tile carried back to its place where it was', async () => {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 1212, 606),
      )
      await renderDashboard()

      fireEvent.mouseDown(handle('Console'), { button: 0, clientX: 20, clientY: 10 })
      fireEvent.mouseMove(window, { clientX: 6 + 450, clientY: 60 })
      await waitFor(() =>
        expect(document.querySelector('[data-grid-item="slot"]')?.getAttribute('style')).toContain(
          'grid-column: 5 / span 4',
        ),
      )
      fireEvent.mouseMove(window, { clientX: 6 + 150, clientY: 60 })
      fireEvent.mouseUp(window)

      expect(useLayoutStore.getState().currentLayout).toEqual([CONSOLE, STATS])
      expect(App.SaveActiveLayout).not.toHaveBeenCalled()
    })

    it('makes room for a tool carried in from the menu', async () => {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 1212, 606),
      )
      useUiStore.setState({ layoutEditing: false })
      await renderDashboard()
      act(() => useLayoutStore.getState().updateLayout([STATS]))
      vi.mocked(App.SaveActiveLayout).mockClear()

      act(() => ui().setDraggingTileId('console'))
      // Over the left half of Overview, which is four cells wide.
      fireEvent.mouseMove(window, { clientX: 6 + 450, clientY: 60 })

      const slot = await waitFor(() => {
        const el = document.querySelector('[data-grid-item="console"]')
        expect(el).not.toBeNull()
        return el
      })
      expect(slot?.getAttribute('style')).toContain('grid-column: 5 / span 2')
      expect(slot?.hasAttribute('data-tile-id')).toBe(false)

      fireEvent.mouseUp(window)

      expect(placeOf('console')).toEqual({ x: 4, y: 0, w: 2, h: 4 })
      expect(placeOf('stats')).toEqual({ x: 6, y: 0, w: 2, h: 4 })
      expect(screen.getByRole('heading', { name: 'Console' })).toBeTruthy()
    })

    it('leaves the layout alone when a neighbour cannot give way', async () => {
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 1212, 606),
      )
      await renderDashboard()

      // Seven columns would leave Overview one column wide.
      fireEvent.mouseDown(screen.getByRole('separator', { name: 'Resize Console' }), {
        button: 0,
      })
      fireEvent.mouseMove(window, { clientX: 6 + 700, clientY: 200 })
      fireEvent.mouseUp(window)

      expect(useLayoutStore.getState().currentLayout).toEqual([CONSOLE, STATS])
      expect(App.SaveActiveLayout).not.toHaveBeenCalled()
    })
  })
})
