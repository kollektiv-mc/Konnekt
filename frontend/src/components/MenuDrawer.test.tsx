import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import * as App from '../../wailsjs/go/main/App'
import { MenuDrawer } from './MenuDrawer'
import { useLayoutStore } from '../stores/useLayoutStore'
import { useRemoteStore } from '../stores/useRemoteStore'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useSettingsStore } from '../stores/useSettingsStore'
import { useUiStore } from '../stores/useUiStore'
import { serializeLayout, type GridItem } from '../lib/grid'

vi.mock('../../wailsjs/go/main/App')

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

const item = (i: string, x = 0): GridItem => ({ i, x, y: 0, w: 4, h: 4 })
const ui = () => useUiStore.getState()
const layouts = () => useLayoutStore.getState()
// The drawer is `inert` while closed, which hides it from role queries.
const menu = () => screen.getByRole('navigation', { name: 'Menu', hidden: true })
const row = (name: string | RegExp) => within(menu()).getByRole('button', { name, hidden: true })

// A click on a tool is a press and a release with no drag between.
const press = (name: string) => {
  fireEvent.mouseDown(row(name), { button: 0, clientX: 10, clientY: 10 })
  fireEvent.mouseUp(window)
}

describe('MenuDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(App.SaveActiveLayout).mockResolvedValue(undefined)
    vi.mocked(App.SaveActiveTiles).mockResolvedValue(undefined)
    vi.mocked(App.SaveLayoutPreset).mockResolvedValue(undefined)
    useServerConfigStore.setState({ configs: [], activeId: '' })
    useSettingsStore.setState((s) => ({ settings: { ...s.settings, crateOrder: [] } }))
    useLayoutStore.setState({
      presets: [
        { name: 'Default', layout: serializeLayout([item('console')]) },
        { name: 'Mine', layout: serializeLayout([item('stats')]) },
      ],
      activePresetName: 'Default',
      currentLayout: [item('console')],
      error: null,
    })
    useUiStore.setState({
      drawerOpen: true,
      layoutEditing: false,
      settingsOpen: false,
      serverManagerOpen: false,
      maximizeRequest: null,
      closeRequest: 0,
      draggingTileId: null,
    })
  })

  it('is inert while closed and reachable while open', () => {
    useUiStore.setState({ drawerOpen: false })
    const { rerender } = render(<MenuDrawer />)
    expect(menu().hasAttribute('inert')).toBe(true)
    useUiStore.setState({ drawerOpen: true })
    rerender(<MenuDrawer />)
    expect(menu().hasAttribute('inert')).toBe(false)
  })

  it('closes on Escape', () => {
    render(<MenuDrawer />)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(ui().drawerOpen).toBe(false)
  })

  it('keeps its Escape from the page under it', () => {
    const page = vi.fn()
    window.addEventListener('keydown', page)
    render(<MenuDrawer />)
    fireEvent.keyDown(window, { key: 'Escape' })
    window.removeEventListener('keydown', page)
    expect(page).not.toHaveBeenCalled()
  })

  describe('tools', () => {
    it('opens a tool maximized and closes the drawer', () => {
      render(<MenuDrawer />)
      press('Players')
      expect(ui().maximizeRequest).toEqual({ id: 'players', rect: null })
      expect(ui().drawerOpen).toBe(false)
    })

    it('opens a tool over Settings by closing Settings', () => {
      useUiStore.setState({ settingsOpen: true })
      render(<MenuDrawer />)
      press('Players')
      expect(ui().settingsOpen).toBe(false)
    })

    it('marks only the tools that are not on the dashboard', () => {
      render(<MenuDrawer />)
      const marked = (name: string) => within(row(name)).queryByTestId('tool-unplaced') !== null
      expect(marked('Console')).toBe(false)
      expect(marked('Players')).toBe(true)
    })

    it('picks a tool up for the dashboard when it is dragged out', () => {
      render(<MenuDrawer />)
      fireEvent.mouseDown(row('Players'), { button: 0, clientX: 10, clientY: 10 })
      // jsdom lays nothing out, so every point is outside the list.
      fireEvent.mouseMove(window, { clientX: 600, clientY: 300 })
      expect(ui().draggingTileId).toBe('players')
      expect(ui().drawerOpen).toBe(false)
      fireEvent.mouseUp(window)
    })

    it('names the mods tool by the loader of the active server', () => {
      useServerConfigStore.setState({
        configs: [
          {
            id: 'a',
            name: 'a',
            jarPath: '',
            jvmArgs: [],
            workingDir: '',
            mcVersion: '',
            loader: 'paper',
            loaderVersion: '',
          },
        ],
        activeId: 'a',
      })
      render(<MenuDrawer />)
      row('Plugins')
    })
  })

  describe('layouts', () => {
    it('lists the layouts and marks the one on the dashboard', () => {
      render(<MenuDrawer />)
      expect(row('Default').getAttribute('aria-current')).toBe('true')
      expect(row('Mine').getAttribute('aria-current')).toBe('false')
    })

    it('shows a layout on a click', () => {
      render(<MenuDrawer />)
      fireEvent.click(row('Mine'))
      expect(layouts().activePresetName).toBe('Mine')
      expect(layouts().currentLayout.map((l) => l.i)).toEqual(['stats'])
    })

    it('shows a layout over Settings by closing Settings', () => {
      useUiStore.setState({ settingsOpen: true })
      render(<MenuDrawer />)
      fireEvent.click(row('Mine'))
      expect(ui().settingsOpen).toBe(false)
    })

    it('enters layout editing from Edit and closes the drawer', () => {
      render(<MenuDrawer />)
      fireEvent.click(row('Edit Mine, a layout of yours'))
      expect(layouts().activePresetName).toBe('Mine')
      expect(ui().layoutEditing).toBe(true)
      expect(ui().drawerOpen).toBe(false)
    })

    it('does not call a built-in layout one of yours', () => {
      render(<MenuDrawer />)
      row('Edit Default')
    })

    it('makes the next free Layout name from New layout and edits it', async () => {
      useLayoutStore.setState({
        presets: [...layouts().presets, { name: 'Layout 1', layout: serializeLayout([]) }],
      })
      render(<MenuDrawer />)
      fireEvent.click(row('New layout'))
      await vi.waitFor(() => expect(ui().layoutEditing).toBe(true))
      expect(layouts().activePresetName).toBe('Layout 2')
      expect(App.SaveLayoutPreset).toHaveBeenCalledWith(
        'Layout 2',
        serializeLayout([item('console')]),
      )
    })

    it('shows the layout error', () => {
      useLayoutStore.setState({ error: 'disk full' })
      render(<MenuDrawer />)
      expect(within(menu()).getByRole('alert', { hidden: true }).textContent).toBe('disk full')
    })
  })

  describe('remote access row', () => {
    const state = (patch: Record<string, unknown>) =>
      useRemoteStore.setState((s) => ({ access: { ...s.access, ...patch } }))
    const remote = () => row(/^Remote access/)

    it.each([
      ['off', {}, 'Off'],
      ['on without browsers', { running: true }, 'On'],
      ['on with one browser', { running: true, clients: 1 }, '1 browser'],
      ['on with two browsers', { running: true, clients: 2 }, '2 browsers'],
      ['waiting on a device', { running: true, pendingDevices: [{}] }, 'Waiting for you'],
      ['only Claude reaching it', { localMcp: { running: true } }, 'Claude'],
    ])('says its state when %s', (_n, patch, text) => {
      state({ running: false, clients: 0, pendingDevices: [], approvals: [], ...patch })
      render(<MenuDrawer />)
      expect(remote().textContent).toBe(`Remote access${text}`)
    })

    it('opens the Remote section of Settings', () => {
      render(<MenuDrawer />)
      fireEvent.click(remote())
      expect(ui().settingsOpen).toBe(true)
      expect(ui().settingsSection).toBe('remote')
    })
  })

  it('opens Settings and closes the drawer from the Settings row', () => {
    render(<MenuDrawer />)
    fireEvent.click(row('Settings'))
    expect(ui().settingsOpen).toBe(true)
    expect(ui().drawerOpen).toBe(false)
  })

  it('leaves out layouts when pinned as a phone home screen', () => {
    useUiStore.setState({ drawerOpen: false })
    render(<MenuDrawer pinned />)
    expect(menu().hasAttribute('inert')).toBe(false)
    expect(within(menu()).queryByRole('heading', { name: 'Layouts' })).toBeNull()
    expect(row('Settings')).toBeTruthy()
  })
})
