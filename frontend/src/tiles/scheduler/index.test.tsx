import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import * as App from '../../../wailsjs/go/main/App'
import type { models } from '../../../wailsjs/go/models'
import { useSchedulerStore } from '../../stores/useSchedulerStore'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { useUiStore } from '../../stores/useUiStore'
import { useNotificationsStore } from '../../stores/useNotificationsStore'
import { useSettingsStore } from '../../stores/useSettingsStore'
import { TopBar } from '../../components/TopBar'
import type { ServerConfig } from '../../types'
import { BrowserOpenURL, EventsOn } from '../../../wailsjs/runtime/runtime'
import { EVENTS } from '../../lib/constants'
import { SchedulerTile } from './index'

vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../../wailsjs/runtime/runtime', () => ({
  EventsOn: vi.fn(() => () => {}),
  BrowserOpenURL: vi.fn(),
  // The top bar's window controls.
  Quit: vi.fn(),
  WindowIsMaximised: vi.fn(async () => false),
  WindowMinimise: vi.fn(),
  WindowToggleMaximise: vi.fn(),
}))

// The first import of the editor chunk (React Flow) is what was eating waitFor's 1 s budget on a cold run.
beforeAll(async () => {
  await import('./editor/GraphEditor')
}, 30_000)

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// React Flow measures its viewport; jsdom has no ResizeObserver.
beforeEach(() => {
  vi.mocked(App.GetScheduleRunHistory).mockResolvedValue([])
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

function graph(id: string, name: string): models.Graph {
  return {
    id,
    name,
    enabled: false,
    nodes: [],
    edges: [],
    createdAt: 1,
    updatedAt: 1,
  } as unknown as models.Graph
}

const graphsByServer: Record<string, models.Graph[]> = {
  a: [graph('ga1', 'A first'), graph('ga2', 'A second')],
  b: [graph('gb1', 'B first')],
}

/** The page opens on the schedule list; the graph editor is one click behind it. */
async function openGraph() {
  fireEvent.click(await screen.findByRole('button', { name: 'Open graph' }))
}

/** The graph selector's label: the toolbar's first button holds the name of the graph the editor holds. */
const selected = () => document.querySelector('.nokey button')?.textContent?.trim()

/** The unsaved-changes dot. By role: the confirm dialog carries the same words as its label. */
const unsaved = () => screen.queryByRole('img', { name: /unsaved change/i })

// A server switch remounts the tile (Dashboard keys it `${tile.id}:${serverId}`),
// but the store outlives the remount. GraphEditor's auto-load effect runs before
// the tile's hydrate call, and used to latch the previous server's first graph
// under the new server's id, where save moved it across servers (#446, #429).
describe('the maximized scheduler across a server switch', () => {
  beforeEach(() => {
    vi.mocked(App.GetScheduleGraphs).mockImplementation(async (id: string) => graphsByServer[id])
    vi.mocked(App.GetScheduleBlockDefs).mockResolvedValue([])
    vi.mocked(App.GetScheduleNextRuns).mockResolvedValue({})
    useSchedulerStore.setState({
      serverId: '',
      graphs: [],
      blockDefs: [],
      nextRuns: {},
      loading: false,
      hydratedFor: null,
      error: null,
    })
  })

  it("loads the new server's first graph, not the previous server's", async () => {
    const { rerender } = render(<SchedulerTile key="scheduler:a" serverId="a" maximized />)
    await openGraph()
    await waitFor(() => expect(selected()).toBe('A first'))

    rerender(<SchedulerTile key="scheduler:b" serverId="b" maximized />)
    await openGraph()

    await waitFor(() => expect(selected()).toBe('B first'))
    expect(screen.queryByText('A first')).toBeNull()
  })

  it('holds nothing for a server with no graphs', async () => {
    graphsByServer.c = []
    const { rerender } = render(<SchedulerTile key="scheduler:a" serverId="a" maximized />)
    await screen.findByRole('button', { name: /A first/ })

    rerender(<SchedulerTile key="scheduler:c" serverId="c" maximized />)

    await waitFor(() => expect(useSchedulerStore.getState().hydratedFor).toBe('c'))
    expect(screen.getByText('No schedules')).toBeTruthy()
    expect(screen.queryByText('A first')).toBeNull()
  })
})

// A load schedules a handle re-measure 220ms out, which reaches React Flow's
// requestAnimationFrame. Left running past unmount it fired once jsdom was torn
// down, as an unhandled ReferenceError that failed an unrelated CI run (#492).
describe('the scheduler editor on unmount', () => {
  beforeEach(() => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([graph('g1', 'Only')])
    vi.mocked(App.GetScheduleBlockDefs).mockResolvedValue([])
    vi.mocked(App.GetScheduleNextRuns).mockResolvedValue({})
    useSchedulerStore.setState({
      serverId: '',
      graphs: [],
      blockDefs: [],
      nextRuns: {},
      loading: false,
      hydratedFor: null,
      error: null,
    })
  })

  it('cancels the pending re-measure', async () => {
    const { unmount } = render(<SchedulerTile serverId="a" maximized />)
    await openGraph()
    await waitFor(() => expect(selected()).toBe('Only'))
    unmount()

    const raf = vi.fn()
    vi.stubGlobal('requestAnimationFrame', raf)
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(raf).not.toHaveBeenCalled()
  })
})

function serverCfg(id: string): ServerConfig {
  return {
    id,
    name: id,
    jarPath: '',
    jvmArgs: [],
    workingDir: `/srv/${id}`,
    mcVersion: '1.21.1',
    loader: 'neoforge',
    loaderVersion: '',
  }
}

// Switching server remounts the maximized tile, which threw away an editor's
// unsaved graph without asking. The top bar now asks the editor's own close
// guard first and only switches once the user has answered (#450). Both halves
// are real here, the top bar and the editor, because the contract between them
// is what broke.
describe('switching server from the top bar with the scheduler editor maximized', () => {
  async function renderDirty() {
    render(
      <>
        <TopBar />
        <SchedulerTile serverId="alpha" maximized />
      </>,
    )
    await openGraph()
    await waitFor(() => expect(selected()).toBe('Only'))
    fireEvent.click(screen.getByRole('button', { name: 'Graph actions' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    const input = screen.getByDisplayValue('Only')
    fireEvent.change(input, { target: { value: 'Only, edited' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(unsaved()).not.toBeNull())
  }

  beforeEach(() => {
    vi.clearAllMocks()
    // These run long enough for a load's handle re-measure to fire while mounted,
    // and React Flow reads the viewport transform through a matrix jsdom lacks.
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m22 = 1
      },
    )
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([graph('g1', 'Only')])
    vi.mocked(App.GetScheduleBlockDefs).mockResolvedValue([])
    vi.mocked(App.GetScheduleNextRuns).mockResolvedValue({})
    vi.mocked(App.GetServerConfigs).mockResolvedValue([serverCfg('alpha'), serverCfg('beta')])
    vi.mocked(App.GetActiveServerID).mockResolvedValue('alpha')
    vi.mocked(App.SetActiveServerID).mockResolvedValue(undefined)
    useServerConfigStore.setState({
      configs: [serverCfg('alpha'), serverCfg('beta')],
      activeId: 'alpha',
      error: null,
    })
    useUiStore.setState({ closeGuard: null })
    useSchedulerStore.setState({
      serverId: '',
      graphs: [],
      blockDefs: [],
      nextRuns: {},
      loading: false,
      hydratedFor: null,
      error: null,
    })
  })

  it('asks first, and switches only once the changes are discarded', async () => {
    await renderDirty()

    fireEvent.click(screen.getByRole('tab', { name: /beta/ }))

    expect(screen.getByText('Unsaved changes')).toBeTruthy()
    expect(App.SetActiveServerID).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))

    expect(App.SetActiveServerID).toHaveBeenCalledWith('beta')
  })

  it('leaves the active server and the edits alone on cancel', async () => {
    await renderDirty()

    fireEvent.click(screen.getByRole('tab', { name: /beta/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(App.SetActiveServerID).not.toHaveBeenCalled()
    expect(useServerConfigStore.getState().activeId).toBe('alpha')
    // The dialog plays its exit before it unmounts (usePresence).
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).toBeNull())
    expect(unsaved()).not.toBeNull()
  })

  it('switches at once when the editor is clean', async () => {
    render(
      <>
        <TopBar />
        <SchedulerTile serverId="alpha" maximized />
      </>,
    )
    await openGraph()
    await waitFor(() => expect(selected()).toBe('Only'))

    fireEvent.click(screen.getByRole('tab', { name: /beta/ }))

    expect(screen.queryByText('Unsaved changes')).toBeNull()
    expect(App.SetActiveServerID).toHaveBeenCalledWith('beta')
  })

  // An editor with nothing loaded used to compare its empty state against a
  // saved signature of '', which never matches, so a server with no graphs
  // asked to discard changes nobody made (#526).
  it('switches at once when the server has no graphs', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([])
    render(
      <>
        <TopBar />
        <SchedulerTile serverId="alpha" maximized />
      </>,
    )
    await waitFor(() => expect(useSchedulerStore.getState().hydratedFor).toBe('alpha'))

    fireEvent.click(screen.getByRole('tab', { name: /beta/ }))

    expect(screen.queryByText('Unsaved changes')).toBeNull()
    expect(App.SetActiveServerID).toHaveBeenCalledWith('beta')
  })
})

// A graph that stops the server is warned about when RCON is not confirmed, and
// the warning sits beside Save without gating it. The backend decides what to
// say (scheduler_validate.go); the editor only asks when the set of stopping
// nodes changes, counts the answer in the toolbar and puts the text in a
// bubble, so the toolbar never grows or cuts a sentence (#629).
describe('the scheduler editor warns about a stop', () => {
  const toasts = () => useNotificationsStore.getState().toasts
  const warningButton = () => screen.queryByRole('button', { name: /^\d+ warnings?$/ })
  const RCON_WARNING = 'This graph stops the server, but RCON is not confirmed for it.'
  // The backend names the node a warning is about; the one command node is n1.
  const RCON_ADVICE = [{ nodeId: 'n1', text: RCON_WARNING }] as models.GraphWarning[]

  const commandDef = {
    id: 'action.command',
    category: 'action',
    label: 'Command',
    description: '',
    isTrigger: false,
    controlInputs: ['trigger'],
    controlOutputs: ['onComplete', 'onFailed'],
    dataInputs: [{ id: 'command', label: 'Command', type: 'string' }],
    dataOutputs: [{ id: 'command', label: 'Command sent', type: 'string' }],
    configSchema: [{ key: 'command', label: 'Command', type: 'command' }],
    source: 'native',
  } as unknown as models.BlockDef

  const withCommand = (command: string): models.Graph =>
    ({
      ...graph('g1', 'Only'),
      nodes: [{ id: 'n1', type: 'action.command', config: { command }, position: { x: 0, y: 0 } }],
    }) as unknown as models.Graph

  beforeEach(() => {
    vi.clearAllMocks()
    // Every canvas is asked about now, so no test inherits another's advice.
    vi.mocked(App.GetScheduleGraphWarnings).mockResolvedValue([])
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m22 = 1
      },
    )
    vi.mocked(App.GetScheduleBlockDefs).mockResolvedValue([commandDef])
    vi.mocked(App.GetScheduleNextRuns).mockResolvedValue({})
    useSchedulerStore.setState({
      serverId: '',
      graphs: [],
      blockDefs: [],
      nextRuns: {},
      loading: false,
      hydratedFor: null,
      error: null,
    })
    useNotificationsStore.setState({ toasts: [], dismissedToasts: {} })
  })

  it('shows the answer beside Save and asks for the server it edits', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('__stop__')])
    vi.mocked(App.GetScheduleGraphWarnings).mockResolvedValue(RCON_ADVICE)
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()

    await waitFor(() => expect(warningButton()).not.toBeNull())
    // The icon and the count, the words only for a screen reader.
    expect(warningButton()?.textContent).toBe('1')
    // The bubble is raised from an effect, which can run after the button is
    // already in the DOM, so it is waited for rather than read at once.
    await waitFor(() =>
      expect(toasts()).toEqual([
        expect.objectContaining({
          category: 'warnings',
          tone: 'warn',
          title: 'Scheduler warning',
          text: `Command: ${RCON_WARNING}`,
        }),
      ]),
    )
    expect(App.GetScheduleGraphWarnings).toHaveBeenCalledWith('alpha', expect.anything())
    // Never a gate: Save is still there and enabled.
    fireEvent.click(screen.getByRole('button', { name: 'Graph actions' }))
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('keeps a dismissed bubble closed, and keeps it after close', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('__stop__')])
    vi.mocked(App.GetScheduleGraphWarnings).mockResolvedValue(RCON_ADVICE)
    const { unmount } = render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(toasts()).toHaveLength(1))

    act(() => useNotificationsStore.getState().dismissToast(toasts()[0].id))
    expect(toasts()).toEqual([])
    // The count opens the list and leaves the bubble dismissed.
    fireEvent.click(warningButton() as HTMLElement)
    expect(screen.queryByRole('button', { name: 'Show as notification' })).toBeNull()
    expect(toasts()).toEqual([])

    // Reopening the scheduler on the same warnings does not raise it again.
    unmount()
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(warningButton()).not.toBeNull())
    expect(toasts()).toEqual([])
  })

  it('asks before saving a dirty graph to run it', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('save-all')])
    vi.mocked(App.SaveScheduleGraph).mockImplementation(async (_id, g) => g)
    vi.mocked(App.RunScheduleGraphNow).mockResolvedValue({
      status: 'success',
      nodes: [],
    } as unknown as models.RunRecord)
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(selected()).toBe('Only'))
    fireEvent.click(screen.getByRole('button', { name: 'Graph actions' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    const input = screen.getByDisplayValue('Only')
    fireEvent.change(input, { target: { value: 'Only, edited' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(unsaved()).not.toBeNull())

    // Cancel leaves the changes unsaved and runs nothing.
    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    expect(screen.getByText('Run uses the saved graph. Save your changes and run it?')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(App.SaveScheduleGraph).not.toHaveBeenCalled()
    expect(App.RunScheduleGraphNow).not.toHaveBeenCalled()
    expect(unsaved()).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save & run' }))
    await waitFor(() => expect(App.RunScheduleGraphNow).toHaveBeenCalled())
    expect(App.SaveScheduleGraph).toHaveBeenCalled()
  })

  it('runs a saved graph without asking', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('save-all')])
    vi.mocked(App.SaveScheduleGraph).mockImplementation(async (_id, g) => g)
    vi.mocked(App.RunScheduleGraphNow).mockResolvedValue({
      status: 'success',
      nodes: [],
    } as unknown as models.RunRecord)
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(selected()).toBe('Only'))

    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    expect(screen.queryByRole('button', { name: 'Save & run' })).toBeNull()
    await waitFor(() => expect(App.RunScheduleGraphNow).toHaveBeenCalled())
  })

  // The message that wrapped the toolbar to four lines. The toolbar keeps two
  // words; the reason is in the bubble, whole.
  it('shows a failed run as two words, with the reason in a bubble', async () => {
    const reason =
      'cannot read the previous snapshot from "Frangfurd DH": s3 GetObject dh/latest.json: ' +
      'status 403 RequestTimeTooSkewed: The difference between the request time and the ' +
      "server's time is too large."
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('save-all')])
    vi.mocked(App.SaveScheduleGraph).mockImplementation(async (_id, g) => g)
    vi.mocked(App.RunScheduleGraphNow).mockResolvedValue({
      status: 'failed',
      error: reason,
      nodes: [],
    } as unknown as models.RunRecord)
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(selected()).toBe('Only'))

    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    const indicator = await screen.findByRole('button', { name: 'run failed' })
    expect(indicator.className).toContain('whitespace-nowrap')
    // The bubble itself is App's, raised from the run's event for every run.
    expect(toasts()).toEqual([])

    // Clicking it brings the reason back in that bubble and clears the toolbar.
    fireEvent.click(indicator)
    expect(toasts()).toEqual([
      expect.objectContaining({
        key: 'scheduler:run:g1',
        category: 'errors',
        title: 'Run failed: Only',
        text: reason,
      }),
    ])
    expect(screen.queryByRole('button', { name: 'run failed' })).toBeNull()
  })

  // The editor gates on the toggle itself rather than through lib/toast (see
  // GraphEditor.tsx), so it is held to the same rule here.
  it('raises no error bubble with errors turned off, until the indicator is clicked', async () => {
    const prev = useSettingsStore.getState().settings
    useSettingsStore.setState({ settings: { ...prev, toastsOff: { errors: true } } })
    try {
      vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('save-all')])
      vi.mocked(App.SaveScheduleGraph).mockImplementation(async (_id, g) => g)
      vi.mocked(App.RunScheduleGraphNow).mockResolvedValue({
        status: 'failed',
        error: 'the reason',
        nodes: [],
      } as unknown as models.RunRecord)
      render(<SchedulerTile serverId="alpha" maximized />)
      await openGraph()
      await waitFor(() => expect(selected()).toBe('Only'))

      fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
      const indicator = await screen.findByRole('button', { name: 'run failed' })
      expect(toasts()).toEqual([])

      fireEvent.click(indicator)
      expect(toasts()).toEqual([expect.objectContaining({ text: 'the reason' })])
    } finally {
      useSettingsStore.setState({ settings: prev })
    }
  })

  // A destination or retention warning is about a block that stops nothing,
  // so a graph without a stop is asked about too.
  it('asks about a graph with nothing that stops the server', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('save-all')])
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(selected()).toBe('Only'))

    await waitFor(() => expect(App.GetScheduleGraphWarnings).toHaveBeenCalled())
    expect(warningButton()).toBeNull()
    expect(toasts()).toEqual([])
  })

  it('shows nothing when the backend has no warning', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('__restart__')])
    vi.mocked(App.GetScheduleGraphWarnings).mockResolvedValue([])
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()

    await waitFor(() => expect(App.GetScheduleGraphWarnings).toHaveBeenCalled())
    expect(warningButton()).toBeNull()
    expect(toasts()).toEqual([])
  })

  // The count's list goes to the block: its row selects the node, which opens
  // the panel. (The canvas draws no nodes in jsdom, so the block's own triangle
  // is held in BlockNode.test.tsx.)
  const panel = () => screen.queryByRole('tablist', { name: 'Inspector' })
  const openPanelFromList = () => {
    fireEvent.click(warningButton() as HTMLElement)
    fireEvent.click(screen.getByText(RCON_WARNING))
  }

  it('selects the block, and opens its panel, from a list row', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('__stop__')])
    vi.mocked(App.GetScheduleGraphWarnings).mockResolvedValue(RCON_ADVICE)
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(warningButton()).not.toBeNull())

    expect(panel()).toBeNull()
    openPanelFromList()
    expect(panel()).not.toBeNull()
  })

  it('opens the docs of the selected block on F1, never without one', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('__stop__')])
    vi.mocked(App.GetScheduleGraphWarnings).mockResolvedValue(RCON_ADVICE)
    vi.mocked(App.PreviewScheduleNode).mockResolvedValue({
      attributes: [],
      console: [],
    } as unknown as models.NodePreview)
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(warningButton()).not.toBeNull())
    fireEvent.keyDown(window, { key: 'F1' })
    expect(BrowserOpenURL).not.toHaveBeenCalled()

    openPanelFromList()
    fireEvent.keyDown(window, { key: 'F1' })
    expect(BrowserOpenURL).toHaveBeenCalledWith(
      'https://konnekt.pages.dev/docs/blocks/action-command',
    )
  })

  // A failure outlives the highlight, which clears when the run does, and goes
  // when the next run starts. The data tab says what the node was warned about
  // and what failed.
  it('shows a node its warning and its last-run failure', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('__stop__')])
    vi.mocked(App.GetScheduleGraphWarnings).mockResolvedValue(RCON_ADVICE)
    vi.mocked(App.PreviewScheduleNode).mockResolvedValue({
      attributes: [],
      console: [],
    } as unknown as models.NodePreview)
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()
    await waitFor(() => expect(warningButton()).not.toBeNull())
    openPanelFromList()
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }))
    expect(screen.getByTestId('node-warnings').textContent).toContain(RCON_WARNING)
    fireEvent.click(screen.getByRole('tab', { name: 'Config' }))
    expect(screen.queryByTestId('node-last-run')).toBeNull()

    const on = (name: string) => {
      const call = vi.mocked(EventsOn).mock.calls.find((c) => c[0] === name)
      return call?.[1] as (p: unknown) => void
    }
    act(() =>
      on(EVENTS.SCHEDULE_NODE_FINISHED)({
        graphId: 'g1',
        nodeId: 'n1',
        status: 'failed',
        error: 'bucket unreachable',
      }),
    )
    expect(screen.getByTestId('node-last-run').textContent).toContain('bucket unreachable')

    act(() => on(EVENTS.SCHEDULE_RUN_STARTED)({ graphId: 'g1' }))
    expect(screen.queryByTestId('node-last-run')).toBeNull()
  })

  it('leaves no warning, and no banner, when the ask fails', async () => {
    vi.mocked(App.GetScheduleGraphs).mockResolvedValue([withCommand('__stop__')])
    vi.mocked(App.GetScheduleGraphWarnings).mockRejectedValue(new Error('no bridge'))
    render(<SchedulerTile serverId="alpha" maximized />)
    await openGraph()

    await waitFor(() => expect(App.GetScheduleGraphWarnings).toHaveBeenCalled())
    expect(warningButton()).toBeNull()
    expect(toasts()).toEqual([])
    expect(screen.queryByText('scheduler error')).toBeNull()
  })
})
