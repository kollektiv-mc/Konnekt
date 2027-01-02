import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import * as App from '../../wailsjs/go/main/App'
import { TopBar } from './TopBar'
import { NEW_SERVER } from './ServerManager'
import { useServerConfigStore } from '../stores/useServerConfigStore'
import { useServerStore } from '../stores/useServerStore'
import { useLayoutStore } from '../stores/useLayoutStore'
import { useUiStore } from '../stores/useUiStore'
import type { ServerConfig } from '../types'

vi.mock('../../wailsjs/go/main/App')
vi.mock('../../wailsjs/runtime/runtime', () => ({
  Quit: vi.fn(),
  WindowIsMaximised: vi.fn(async () => false),
  WindowMinimise: vi.fn(),
  WindowToggleMaximise: vi.fn(),
  EventsOn: vi.fn(() => () => {}),
}))

const phone = vi.hoisted(() => ({ on: false }))
vi.mock('../hooks/useIsPhone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/useIsPhone')>()),
  useIsPhone: () => phone.on,
}))

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

const cfg = (id: string, loader = 'neoforge'): ServerConfig => ({
  id,
  name: id,
  jarPath: '',
  jvmArgs: [],
  workingDir: `/srv/${id}`,
  mcVersion: '1.21.1',
  loader,
  loaderVersion: '',
})

const ui = () => useUiStore.getState()
const tab = (name: string) => screen.getByRole('tab', { name })
const button = (name: string) => screen.getByRole('button', { name })
const gone = (name: string) => expect(screen.queryByRole('button', { name })).toBeNull()

describe('TopBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(App.GetServerConfigs).mockResolvedValue([cfg('alpha'), cfg('beta', 'paper')])
    vi.mocked(App.GetActiveServerID).mockResolvedValue('alpha')
    vi.mocked(App.SetActiveServerID).mockResolvedValue(undefined)
    vi.mocked(App.StartServer).mockResolvedValue(undefined)
    useServerConfigStore.setState({
      configs: [cfg('alpha'), cfg('beta', 'paper')],
      activeId: 'alpha',
      error: null,
    })
    useServerStore.getState().reset()
    useServerStore.setState({ runningById: {} })
    useLayoutStore.setState({ activePresetName: 'Default' })
    useUiStore.setState({
      closeGuard: null,
      serverManagerOpen: false,
      serverManagerSelection: '',
      settingsOpen: false,
      layoutEditing: false,
      maximizedTileId: null,
      closeRequest: 0,
    })
  })

  describe('server tabs', () => {
    it('marks the active server and selects another on click', () => {
      render(<TopBar />)
      expect(tab('alpha').getAttribute('aria-selected')).toBe('true')
      expect(tab('beta').getAttribute('aria-selected')).toBe('false')

      fireEvent.click(tab('beta'))

      expect(App.SetActiveServerID).toHaveBeenCalledWith('beta')
    })

    it('says which servers run, selected or not', () => {
      useServerStore.getState().setRunning('beta', true)
      render(<TopBar />)
      tab('alpha')
      tab('beta, running')
    })

    it('opens adding a server from the plus tab and selects it', () => {
      render(<TopBar />)
      fireEvent.click(tab('Add server'))

      expect(ui().serverManagerOpen).toBe(true)
      expect(ui().serverManagerSelection).toBe(NEW_SERVER)
      expect(tab('Add server').getAttribute('aria-selected')).toBe('true')
      expect(tab('alpha').getAttribute('aria-selected')).toBe('false')
    })

    it('selects no server while Settings is open', () => {
      useUiStore.setState({ settingsOpen: true })
      render(<TopBar />)
      expect(tab('alpha').getAttribute('aria-selected')).toBe('false')
      expect(tab('beta').getAttribute('aria-selected')).toBe('false')
    })

    it('closes Settings when a server is chosen', () => {
      useUiStore.setState({ settingsOpen: true })
      render(<TopBar />)
      fireEvent.click(tab('beta'))
      expect(ui().settingsOpen).toBe(false)
    })

    it('opens the server manager on the edited server from the context menu', () => {
      render(<TopBar />)
      fireEvent.contextMenu(tab('beta'))
      fireEvent.click(screen.getByRole('menuitem', { name: 'Edit server' }))
      expect(ui().serverManagerSelection).toBe('beta')
      expect(tab('beta').getAttribute('aria-selected')).toBe('true')
    })
  })

  describe('right-hand actions', () => {
    it('offers Start while the server is off, and starts it', () => {
      render(<TopBar />)
      fireEvent.click(button('Start'))
      expect(App.StartServer).toHaveBeenCalledWith('alpha')
      gone('Stop')
    })

    it('offers Stop and Restart while the server runs', () => {
      useServerStore.setState({ status: { ...useServerStore.getState().status, running: true } })
      render(<TopBar />)
      button('Stop')
      button('Restart')
      gone('Start')
    })

    it('offers Force stop instead of Stop while it is stopping', () => {
      useServerStore.setState({
        status: { ...useServerStore.getState().status, running: true, state: 'stopping' },
      })
      render(<TopBar />)
      button('Force stop')
      expect((button('Restart') as HTMLButtonElement).disabled).toBe(true)
    })

    it('closes the open tile by its name for this server', () => {
      useUiStore.setState({ maximizedTileId: 'mods' })
      useServerConfigStore.setState({ activeId: 'beta' })
      render(<TopBar />)
      gone('Start')

      fireEvent.click(button('Close Plugins'))

      expect(ui().closeRequest).toBe(1)
    })

    it('names the mods tile Mods on a mod loader', () => {
      useUiStore.setState({ maximizedTileId: 'mods' })
      render(<TopBar />)
      button('Close Mods')
    })

    it('closes Settings', () => {
      useUiStore.setState({ settingsOpen: true })
      render(<TopBar />)
      fireEvent.click(button('Close Settings'))
      expect(ui().settingsOpen).toBe(false)
    })

    it('closes the server manager when editing a server', () => {
      useUiStore.setState({ serverManagerOpen: true, serverManagerSelection: 'alpha' })
      render(<TopBar />)
      fireEvent.click(button('Close'))
      expect(ui().serverManagerOpen).toBe(false)
    })

    it('shows no action while a server is being added', () => {
      useUiStore.setState({ serverManagerOpen: true, serverManagerSelection: NEW_SERVER })
      render(<TopBar />)
      gone('Start')
      gone('Close')
      gone('Done')
    })

    it('shows Reset and Done, and no Delete, for a built-in layout', () => {
      useUiStore.setState({ layoutEditing: true })
      render(<TopBar />)
      screen.getByText('Editing layout: Default')
      button('Reset')
      button('Done')
      gone('Delete')
      gone('Start')
    })

    it('offers Delete for a layout of the user', () => {
      useLayoutStore.setState({ activePresetName: 'Mine' })
      useUiStore.setState({ layoutEditing: true })
      render(<TopBar />)
      button('Delete')
    })

    it('saves the layout and leaves editing on Done', () => {
      const save = vi.fn(async () => {})
      useLayoutStore.setState({ savePreset: save })
      useUiStore.setState({ layoutEditing: true })
      render(<TopBar />)

      fireEvent.click(button('Done'))

      expect(save).toHaveBeenCalledWith('Default')
      expect(ui().layoutEditing).toBe(false)
    })

    it('puts the layout back on Reset', () => {
      const reset = vi.fn()
      useLayoutStore.setState({ resetPreset: reset })
      useUiStore.setState({ layoutEditing: true })
      render(<TopBar />)
      fireEvent.click(button('Reset'))
      expect(reset).toHaveBeenCalledWith('Default')
    })

    it('shows no power action without a server', () => {
      useServerConfigStore.setState({ configs: [], activeId: '' })
      render(<TopBar />)
      gone('Start')
    })
  })

  it('opens the menu drawer from the menu button', () => {
    useUiStore.setState({ drawerOpen: false })
    render(<TopBar />)
    fireEvent.click(button('Menu'))
    expect(ui().drawerOpen).toBe(true)
  })

  describe('on a phone', () => {
    beforeEach(() => {
      phone.on = true
    })
    afterEach(() => {
      phone.on = false
    })

    it('shows the server picker and power, no tabs, at home', () => {
      render(<TopBar />)
      expect(screen.queryByRole('tablist')).toBeNull()
      expect(button('alpha').getAttribute('aria-haspopup')).toBe('menu')
      button('Start')
    })

    it('switches server from the picker', () => {
      render(<TopBar />)
      fireEvent.click(button('alpha'))
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'beta' }))
      expect(App.SetActiveServerID).toHaveBeenCalledWith('beta')
    })

    it('says in the picker which servers run', () => {
      useServerStore.getState().setRunning('beta', true)
      render(<TopBar />)
      fireEvent.click(button('alpha'))
      screen.getByRole('menuitemradio', { name: 'alpha' })
      screen.getByRole('menuitemradio', { name: /^beta\s*Running$/ })
    })

    it('names the open tool and steps back from it', () => {
      useUiStore.setState({ maximizedTileId: 'players' })
      render(<TopBar />)
      expect(screen.getByRole('heading', { name: 'Players' })).toBeTruthy()
      fireEvent.click(button('Back'))
      expect(ui().closeRequest).toBe(1)
    })

    it('names an open detail by its label', () => {
      useUiStore.setState({
        maximizedTileId: 'players',
        innerPage: { label: 'Snadrochka', close: vi.fn() },
      })
      render(<TopBar />)
      expect(screen.getByRole('heading', { name: 'Snadrochka' })).toBeTruthy()
      useUiStore.setState({ innerPage: null })
    })

    it('closes Settings from Back', () => {
      useUiStore.setState({ settingsOpen: true })
      render(<TopBar />)
      fireEvent.click(button('Back'))
      expect(ui().settingsOpen).toBe(false)
    })
  })
})
