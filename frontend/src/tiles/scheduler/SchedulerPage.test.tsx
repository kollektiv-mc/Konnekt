import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import { models } from '../../../wailsjs/go/models'
import { useUiStore } from '../../stores/useUiStore'
import { SchedulerPage } from './SchedulerPage'

vi.mock('../../../wailsjs/go/main/App')

// The editor pulls in React Flow; this page only has to hand it the schedule to open.
vi.mock('./editor/GraphEditor', () => ({
  GraphEditor: ({ openGraphId }: { openGraphId?: string }) => (
    <div data-testid="editor">{openGraphId}</div>
  ),
}))

afterEach(cleanup)

const blockDefs = [
  models.BlockDef.createFrom({
    id: 'trigger.cron',
    category: 'trigger',
    label: 'Cron Schedule',
    isTrigger: true,
  }),
  models.BlockDef.createFrom({ id: 'action.delay', category: 'action', label: 'Delay' }),
]

function graph(id: string, name: string, enabled = true): models.Graph {
  return models.Graph.createFrom({
    id,
    name,
    enabled,
    nodes: [
      { id: 't', type: 'trigger.cron', config: { cron: '0 4 * * 0' }, position: { x: 0, y: 0 } },
      { id: 'd', type: 'action.delay', config: { seconds: 5 }, position: { x: 1, y: 0 } },
    ],
    edges: [{ id: 'e', kind: 'control', source: 't', sourcePort: 'onComplete', target: 'd' }],
  })
}

const run = (graphId: string, over: Partial<models.RunRecord> = {}) =>
  models.RunRecord.createFrom({
    id: `run-${graphId}`,
    graphId,
    status: 'success',
    trigger: 'time',
    startedAt: 1_000_000,
    finishedAt: 1_000_000 + 252_000,
    nodes: [{ nodeId: 'd', downtimeMs: 108_000 }],
    ...over,
  })

const handlers = {
  onSave: vi.fn(async (g: models.Graph) => models.Graph.createFrom({ ...g, id: g.id || 'new' })),
  onDelete: vi.fn(async () => {}),
  onSetEnabled: vi.fn(async () => {}),
  onRun: vi.fn(async () => run('a')),
  onPreviewNode: vi.fn(),
  onRunFinished: vi.fn(),
}

function renderPage(
  graphs: models.Graph[],
  runs: models.RunRecord[] = [],
  error: string | null = null,
) {
  return render(
    <SchedulerPage
      graphs={graphs}
      blockDefs={blockDefs}
      nextRuns={{}}
      runs={runs}
      loading={false}
      error={error}
      {...handlers}
    />,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('SchedulerPage', () => {
  it('shows the selected schedule with its chain and last run', () => {
    renderPage([graph('a', 'Alpha'), graph('b', 'Beta')], [run('a')])
    fireEvent.click(screen.getByRole('button', { name: /Beta/ }))
    expect(screen.getByRole('heading', { name: 'Beta' })).toBeTruthy()
    expect(screen.getByText('Step 1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Alpha/ }))
    expect(screen.getAllByText('4 min 12 s').length).toBeGreaterThan(0)
    expect(screen.getAllByText('1 min 48 s').length).toBeGreaterThan(0)
  })

  it('says a schedule has not run when its history is empty', () => {
    renderPage([graph('a', 'Alpha')], [run('b')])
    expect(screen.getByText('Not run yet')).toBeTruthy()
    expect(screen.getByText('No runs yet')).toBeTruthy()
  })

  it('switches a schedule on and off', () => {
    renderPage([graph('a', 'Alpha')])
    fireEvent.click(screen.getByRole('switch', { name: 'Enabled' }))
    expect(handlers.onSetEnabled).toHaveBeenCalledWith('a', false)
  })

  it('runs the schedule and reloads the history afterwards', async () => {
    renderPage([graph('a', 'Alpha')])
    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    await waitFor(() => expect(handlers.onRunFinished).toHaveBeenCalled())
    expect(handlers.onRun).toHaveBeenCalledWith('a')
    expect(screen.getByText('done (1 nodes)')).toBeTruthy()
  })

  it('makes a new schedule with a name no other has', async () => {
    renderPage([graph('a', 'New schedule')])
    fireEvent.click(screen.getByRole('button', { name: 'New schedule' }))
    await waitFor(() => expect(handlers.onSave).toHaveBeenCalled())
    const saved = handlers.onSave.mock.calls[0][0]
    expect([saved.id ?? '', saved.name, saved.enabled]).toEqual(['', 'New schedule 2', false])
  })

  it('duplicates as a disabled copy', async () => {
    renderPage([graph('a', 'Alpha')])
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }))
    await waitFor(() => expect(handlers.onSave).toHaveBeenCalled())
    const copy = handlers.onSave.mock.calls[0][0]
    expect([copy.id, copy.name, copy.enabled, copy.nodes.length]).toEqual([
      '',
      'Alpha copy',
      false,
      2,
    ])
  })

  it('renames through a dialog', async () => {
    renderPage([graph('a', 'Alpha')])
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Rename' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Omega' } })
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    await waitFor(() => expect(handlers.onSave).toHaveBeenCalled())
    expect(handlers.onSave.mock.calls[0][0].name).toBe('Omega')
  })

  it('deletes only after the dialog is confirmed', async () => {
    renderPage([graph('a', 'Alpha')])
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    expect(handlers.onDelete).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(handlers.onDelete).toHaveBeenCalledWith('a'))
  })

  it('opens the editor on the selected schedule', async () => {
    renderPage([graph('a', 'Alpha'), graph('b', 'Beta')])
    fireEvent.click(screen.getByRole('button', { name: /Beta/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Open graph' }))
    expect((await screen.findByTestId('editor')).textContent).toBe('b')
  })

  it("steps back from the graph to the page on the bar's close", async () => {
    renderPage([graph('a', 'Alpha')])
    fireEvent.click(screen.getByRole('button', { name: 'Open graph' }))
    await screen.findByTestId('editor')
    expect(useUiStore.getState().innerPage?.label).toBe('graph')

    act(() => useUiStore.getState().innerPage?.close())

    expect(screen.queryByTestId('editor')).toBeNull()
    expect(screen.getByRole('button', { name: 'Open graph' })).toBeTruthy()
    expect(useUiStore.getState().innerPage).toBeNull()
  })

  it('leaves the graph open while its guard holds the close', async () => {
    renderPage([graph('a', 'Alpha')])
    fireEvent.click(screen.getByRole('button', { name: 'Open graph' }))
    await screen.findByTestId('editor')
    act(() => useUiStore.getState().setCloseGuard(() => true))

    act(() => useUiStore.getState().innerPage?.close())

    expect(screen.getByTestId('editor')).toBeTruthy()
    act(() => useUiStore.getState().setCloseGuard(null))
  })

  it('says the scheduler is unavailable when nothing loaded and it failed', () => {
    renderPage([], [], 'bridge down')
    expect(screen.getByText('Scheduler unavailable')).toBeTruthy()
  })
})
