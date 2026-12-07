import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, within, waitFor, act } from '@testing-library/react'
import type { Edge as FlowEdge } from '@xyflow/react'
import type { models } from '../../../../wailsjs/go/models'
import { NO_GRAPH_KEYS } from './blockMeta'
import { clearClipboard, writeClipboard } from './clipboard'
import type { BlockFlowNode } from './graphMapping'
import { Toolbar, type ViewOptions } from './Toolbar'

vi.mock('../../../../wailsjs/go/main/App')

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)
beforeEach(clearClipboard)

const graphs = [
  { id: 'g1', name: 'Nightly', nodes: [], edges: [] },
  { id: 'g2', name: 'Weekly', nodes: [], edges: [] },
] as unknown as models.Graph[]

function node(id: string, blockType: string, label: string, selected = false): BlockFlowNode {
  return {
    id,
    type: 'block',
    position: { x: 0, y: 0 },
    selected,
    data: { blockType, config: {}, label },
  }
}

const defMap = new Map<string, models.BlockDef>([
  ['action.command', { id: 'action.command', label: 'Command' } as models.BlockDef],
  ['trigger.cron', { id: 'trigger.cron', label: 'Cron' } as models.BlockDef],
])

function viewOptions(over: Partial<ViewOptions> = {}): ViewOptions {
  return {
    curvedEdges: true,
    onToggleCurvedEdges: vi.fn(),
    snapToGrid: false,
    onToggleSnapToGrid: vi.fn(),
    onZoomIn: vi.fn(),
    onZoomOut: vi.fn(),
    onFitView: vi.fn(),
    blocksOpen: true,
    onToggleBlocks: vi.fn(),
    minimap: false,
    onToggleMinimap: vi.fn(),
    ...over,
  }
}

function handlers() {
  return {
    onLoadGraph: vi.fn(),
    onNewGraph: vi.fn(),
    onAdd: vi.fn(),
    view: viewOptions(),
    edit: {
      undo: vi.fn(),
      redo: vi.fn(),
      cut: vi.fn(),
      copy: vi.fn(),
      duplicate: vi.fn(),
      paste: vi.fn(),
      deleteSelected: vi.fn(),
      select: vi.fn(),
      openDocs: vi.fn(),
    },
    onToggleEnabled: vi.fn(),
    onRun: vi.fn(),
    onSave: vi.fn(),
    onRename: vi.fn(),
    onDuplicateGraph: vi.fn(),
    onDeleteGraph: vi.fn(),
    onErrorClick: vi.fn(),
    onRunStatusClick: vi.fn(),
    onSelectNode: vi.fn(),
  }
}

type Overrides = Partial<React.ComponentProps<typeof Toolbar>>

const BASE = {
  graphs,
  graphId: 'g1',
  graphName: 'Nightly',
  graphEnabled: false,
  changes: 0,
  lastRun: null,
  saving: false,
  nodes: [] as BlockFlowNode[],
  edges: [] as FlowEdge[],
  defMap,
  canUndo: false,
  canRedo: false,
  runStatus: null,
  schedulerError: null,
  warnings: [] as models.GraphWarning[],
}

function setup(overrides: Overrides = {}) {
  const h = handlers()
  const props: React.ComponentProps<typeof Toolbar> = { ...BASE, ...h, ...overrides }
  render(<Toolbar {...props} />)
  return h
}

const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement
const openEdit = () => fireEvent.click(button('Edit'))
const openOverflow = () => fireEvent.click(button('Graph actions'))
const enabled = () => screen.getByRole('switch', { name: 'Enabled' })

const warn = (nodeId: string, ...texts: string[]) =>
  texts.map((text) => ({ nodeId, text })) as models.GraphWarning[]

const canvas = [
  node('a', 'action.command', 'Command', true),
  node('b', 'action.command', 'Command'),
  node('c', 'trigger.cron', 'Cron'),
]

describe('the toolbar bar', () => {
  it('shows the graph name with the unsaved square beside it', () => {
    setup({ changes: 2 })
    const picker = button(/Nightly/)
    expect(within(picker).getByLabelText('Unsaved changes')).toBeTruthy()
  })

  it('has no square on a clean graph', () => {
    setup()
    expect(screen.queryByLabelText('Unsaved changes')).toBeNull()
  })

  it('has neither a new button nor a rename field of its own', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'new' })).toBeNull()
    expect(screen.queryByLabelText('Click to rename')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('says so when there is no graph', () => {
    setup({ graphs: [], graphId: null, graphName: '' })
    expect(button(/No graphs/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Run now' })).toBeNull()
    expect(screen.queryByRole('switch', { name: 'Enabled' })).toBeNull()
  })

  it('keeps run, switch, warnings and status on the bar', () => {
    const h = setup({
      graphEnabled: true,
      warnings: warn('a', 'stops the server', 'another'),
      runStatus: { text: 'run failed', failed: true, detail: 'why' },
    })
    fireEvent.click(button('Run now'))
    fireEvent.click(enabled())
    expect(button('2 warnings')).toBeTruthy()
    fireEvent.click(button('run failed'))
    expect(h.onRun).toHaveBeenCalledOnce()
    expect(h.onToggleEnabled).toHaveBeenCalledOnce()
    expect(h.onRunStatusClick).toHaveBeenCalledWith(expect.objectContaining({ text: 'run failed' }))
  })

  it('shows a scheduler error in the same slot', () => {
    const h = setup({ schedulerError: 'save refused' })
    fireEvent.click(button('Scheduler error'))
    expect(h.onErrorClick).toHaveBeenCalledOnce()
  })

  it('saves from the bar', () => {
    const h = setup()
    fireEvent.click(button('Save'))
    expect(h.onSave).toHaveBeenCalledOnce()
  })

  it('shows a save in progress and disables the button', () => {
    setup({ saving: true })
    expect(button('Saving…').disabled).toBe(true)
  })

  it('puts the switch left of the overflow button', () => {
    setup()
    const overflow = button('Graph actions')
    expect(
      enabled().compareDocumentPosition(overflow) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('has no del button on the bar, with or without a selection', () => {
    setup({ nodes: canvas })
    expect(screen.queryByRole('button', { name: /^del/i })).toBeNull()
  })

  it('reads On or Off beside the switch', () => {
    setup({ graphEnabled: true })
    expect(enabled().getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('On').className).not.toContain('invisible')
    cleanup()
    setup({ graphEnabled: false })
    expect(screen.getByText('Off').className).not.toContain('invisible')
  })

  it('puts Edit, Add and View in that order', () => {
    setup()
    const order = [button('Edit'), button('Add'), button('View')]
    for (let i = 1; i < order.length; i++) {
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    }
  })
})

describe('the status text', () => {
  it('says how many edits are unsaved', () => {
    setup({ changes: 3, lastRun: 'Last run 30 Nov, 04:00, done' })
    expect(screen.getByText('3 unsaved changes')).toBeTruthy()
    expect(screen.queryByText(/Last run/)).toBeNull()
  })

  it('uses the singular for one edit', () => {
    setup({ changes: 1 })
    expect(screen.getByText('1 unsaved change')).toBeTruthy()
  })

  it('shows the last run when the graph is saved', () => {
    setup({ lastRun: 'Last run 30 Nov, 04:00, done' })
    expect(screen.getByText('Last run 30 Nov, 04:00, done')).toBeTruthy()
  })

  it('shows a run in progress over both', () => {
    setup({ changes: 2, runStatus: { text: 'running…', failed: false } })
    expect(screen.getByText('running…')).toBeTruthy()
    expect(screen.queryByText(/unsaved/)).toBeNull()
  })
})

// jsdom lays nothing out, so the bar's geometry is pinned as classes.
describe('the bar geometry', () => {
  it('makes the name panel as wide as the block crate', () => {
    setup()
    expect(button(/Nightly/).closest('[class*="w-[220px]"]')).not.toBeNull()
  })

  it('keeps the unsaved square out of the name text', () => {
    setup({ changes: 1 })
    const dot = screen.getByLabelText('Unsaved changes')
    const name = within(button(/Nightly/)).getByText('Nightly')
    expect(name.contains(dot)).toBe(false)
  })

  it('shows no pointer cursor on the menu buttons or their rows', () => {
    setup({ nodes: canvas })
    openEdit()
    const own = screen
      .getAllByRole('button')
      .filter((b) => /^(Edit|Add|View|Undo|Cut|Delete)/.test(b.textContent ?? ''))
    expect(own.length).toBeGreaterThan(3)
    for (const b of own) expect(b.className).not.toContain('cursor-pointer')
  })
})

describe('the graph menu', () => {
  it('lists the graphs and loads the one picked', () => {
    const h = setup()
    fireEvent.click(button(/Nightly/))
    fireEvent.click(button(/^Weekly/))
    expect(h.onLoadGraph).toHaveBeenCalledWith(graphs[1])
  })

  it('starts a new graph from a row of its own', () => {
    const h = setup()
    fireEvent.click(button(/Nightly/))
    fireEvent.click(button('New graph'))
    expect(h.onNewGraph).toHaveBeenCalledOnce()
  })

  it('offers new graph when there are no graphs yet', () => {
    const h = setup({ graphs: [], graphId: null, graphName: '' })
    fireEvent.click(button(/No graphs/))
    fireEvent.click(button('New graph'))
    expect(h.onNewGraph).toHaveBeenCalledOnce()
  })

  it('names an unsaved new graph in the list', () => {
    setup({ graphId: '', graphName: 'Fresh' })
    fireEvent.click(button(/Fresh/))
    // The picker itself, and the one row for the graph that is not saved yet.
    expect(screen.getAllByRole('button', { name: 'Fresh' })).toHaveLength(2)
  })

  it('marks the current graph and shows the others by short id', () => {
    setup({
      graphs: [{ ...graphs[0], id: '3f9a0c7e' }, graphs[1]] as models.Graph[],
      graphId: '3f9a0c7e',
    })
    fireEvent.click(button(/Nightly/))
    expect(
      screen.getAllByRole('button', { name: /^Nightly/ })[1].getAttribute('aria-current'),
    ).toBe('true')
    expect(button(/^Weekly/).textContent).toContain('g2')
  })
})

describe('the view menu', () => {
  const openView = () => fireEvent.click(button('View'))
  const sw = (name: string) => screen.getByRole('switch', { name })

  it('is closed until the button is pressed', () => {
    setup()
    expect(screen.queryByRole('switch', { name: 'Curved connectors' })).toBeNull()
    openView()
    expect(sw('Curved connectors')).toBeTruthy()
  })

  it('lists its rows in the board order', () => {
    setup()
    openView()
    const labels = Array.from(document.querySelectorAll('button')).map((b) => b.textContent)
    const view = labels.slice(labels.indexOf('Curved connectors'))
    expect(view.slice(0, 7)).toEqual([
      'Curved connectors',
      'Snap to grid',
      'Zoom in',
      'Zoom out',
      'Fit view',
      'Blocks panel',
      'Minimap',
    ])
  })

  it('shows an option on with a check and off without one', () => {
    setup({ view: viewOptions({ curvedEdges: true, snapToGrid: false }) })
    openView()
    expect(sw('Curved connectors').getAttribute('aria-checked')).toBe('true')
    expect(sw('Curved connectors').querySelector('svg')).not.toBeNull()
    expect(sw('Snap to grid').getAttribute('aria-checked')).toBe('false')
    expect(sw('Snap to grid').querySelector('svg')).toBeNull()
  })

  it('flips the preference and stays open for the next choice', () => {
    const view = viewOptions()
    setup({ view })
    openView()
    fireEvent.click(sw('Curved connectors'))
    expect(view.onToggleCurvedEdges).toHaveBeenCalledOnce()
    expect(sw('Curved connectors')).toBeTruthy()
  })

  it('wires snap to grid, the blocks panel and the minimap', () => {
    const view = viewOptions({ minimap: true })
    setup({ view })
    openView()
    fireEvent.click(sw('Snap to grid'))
    fireEvent.click(sw('Blocks panel'))
    fireEvent.click(sw('Minimap'))
    expect(view.onToggleSnapToGrid).toHaveBeenCalledOnce()
    expect(view.onToggleBlocks).toHaveBeenCalledOnce()
    expect(view.onToggleMinimap).toHaveBeenCalledOnce()
    expect(view.onToggleCurvedEdges).not.toHaveBeenCalled()
    expect(sw('Minimap').getAttribute('aria-checked')).toBe('true')
  })

  it('wires zoom in, zoom out and fit view', () => {
    const view = viewOptions()
    setup({ view })
    openView()
    fireEvent.click(button('Zoom in'))
    fireEvent.click(button('Zoom out'))
    fireEvent.click(button('Fit view'))
    expect(view.onZoomIn).toHaveBeenCalledOnce()
    expect(view.onZoomOut).toHaveBeenCalledOnce()
    expect(view.onFitView).toHaveBeenCalledOnce()
  })
})

describe('the add menu', () => {
  it('opens the quick-add list at the corner under its button', () => {
    const h = setup()
    fireEvent.click(button('Add'))
    expect(h.onAdd).toHaveBeenCalledOnce()
    const at = h.onAdd.mock.calls[0][0]
    expect(typeof at.x).toBe('number')
    expect(typeof at.y).toBe('number')
  })
})

describe('the edit menu', () => {
  it('holds every row, with its shortcut where it has one', () => {
    setup({ nodes: canvas })
    openEdit()
    for (const name of [
      /^Undo/,
      /^Redo/,
      /^Cut/,
      /^Copy/,
      /^Duplicate/,
      /^Paste/,
      /^Delete/,
      /^Select all/,
      /^Deselect all/,
      /^Select by type/,
      /^Select by name/,
      /^Open docs/,
    ]) {
      expect(button(name)).toBeTruthy()
    }
    expect(button(/^Open docs/).textContent).toContain('F1')
    expect(button(/^Undo/).textContent).toContain('Ctrl+Z')
    expect(button(/^Redo/).textContent).toContain('Ctrl+Shift+Z')
    expect(button(/^Cut/).textContent).toContain('Ctrl+X')
    expect(button(/^Copy/).textContent).toContain('Ctrl+C')
    expect(button(/^Duplicate/).textContent).toContain('Ctrl+D')
    expect(button(/^Paste/).textContent).toContain('Ctrl+V')
    expect(button(/^Delete/).textContent).toContain('Del')
  })

  it('disables the rows that have nothing to act on', () => {
    setup()
    openEdit()
    for (const name of [
      /^Undo/,
      /^Redo/,
      /^Cut/,
      /^Copy/,
      /^Duplicate/,
      /^Paste/,
      /^Delete/,
      /^Select all/,
      /^Deselect all/,
      /^Select by type/,
      /^Select by name/,
      /^Open docs/,
    ]) {
      expect(button(name).disabled).toBe(true)
    }
  })

  it('enables the clipboard rows once nodes are selected', () => {
    setup({ nodes: canvas })
    openEdit()
    for (const name of [/^Cut/, /^Copy/, /^Duplicate/, /^Delete/, /^Deselect all/]) {
      expect(button(name).disabled).toBe(false)
    }
    // Nothing has been copied yet.
    expect(button(/^Paste/).disabled).toBe(true)
  })

  it('opens the docs of the one selected block', () => {
    const h = setup({ nodes: canvas })
    openEdit()
    fireEvent.click(button(/^Open docs/))
    expect(h.edit.openDocs).toHaveBeenCalledOnce()
  })

  it('has no docs to open with several blocks selected', () => {
    setup({
      nodes: [
        node('a', 'action.command', 'Command', true),
        node('c', 'trigger.cron', 'Cron', true),
      ],
    })
    openEdit()
    expect(button(/^Open docs/).disabled).toBe(true)
  })

  it('enables paste when something is on the clipboard', () => {
    writeClipboard({ nodes: [], edges: [] })
    setup()
    openEdit()
    expect(button(/^Paste/).disabled).toBe(false)
  })

  it('counts selected edges into delete, but not into the clipboard rows', () => {
    const edges = [{ id: 'e', source: 'a', target: 'b', selected: true }] as FlowEdge[]
    setup({ nodes: [node('a', 'action.command', 'Command')], edges })
    openEdit()
    expect(button(/^Delete/).disabled).toBe(false)
    expect(button(/^Cut/).disabled).toBe(true)
  })

  it('wires undo and redo', () => {
    const h = setup({ canUndo: true, canRedo: true })
    openEdit()
    fireEvent.click(button(/^Undo/))
    openEdit()
    fireEvent.click(button(/^Redo/))
    expect(h.edit.undo).toHaveBeenCalledOnce()
    expect(h.edit.redo).toHaveBeenCalledOnce()
  })

  it.each([
    [/^Cut/, 'cut'],
    [/^Copy/, 'copy'],
    [/^Duplicate/, 'duplicate'],
    [/^Delete/, 'deleteSelected'],
  ] as const)('wires %s to its handler and closes', (name, handler) => {
    const h = setup({ nodes: canvas })
    openEdit()
    fireEvent.click(button(name))
    expect(h.edit[handler]).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: /^Cut/ })).toBeNull()
  })

  it('wires paste', () => {
    writeClipboard({ nodes: [], edges: [] })
    const h = setup()
    openEdit()
    fireEvent.click(button(/^Paste/))
    expect(h.edit.paste).toHaveBeenCalledOnce()
  })

  it('selects all and deselects all', () => {
    const h = setup({ nodes: canvas })
    openEdit()
    fireEvent.click(button(/^Select all/))
    openEdit()
    fireEvent.click(button(/^Deselect all/))
    expect(h.edit.select).toHaveBeenNthCalledWith(1, { kind: 'all' })
    expect(h.edit.select).toHaveBeenNthCalledWith(2, { kind: 'none' })
  })

  it('opens the types present in a fly-out and selects by the one picked', () => {
    const h = setup({ nodes: canvas })
    openEdit()
    fireEvent.click(button(/^Select by type/))
    expect(screen.getAllByRole('button', { name: /^(Command|Cron)$/ })).toHaveLength(2)
    fireEvent.click(button('Cron'))
    expect(h.edit.select).toHaveBeenCalledWith({ kind: 'type', blockType: 'trigger.cron' })
  })

  it('puts the fly-out in the body, outside the popover and its overflow', () => {
    setup({ nodes: canvas })
    openEdit()
    const row = button(/^Select by type/)
    const popover = row.closest('.overflow-hidden') as HTMLElement
    fireEvent.click(row)
    const flyout = screen.getByRole('menu', { name: 'Select by type' })
    expect(flyout.parentElement).toBe(document.body)
    expect(popover.contains(flyout)).toBe(false)
    expect(flyout.className).toContain('fixed')
    // The popover holds the same rows it did: nothing was inserted into it.
    expect(within(popover).queryByRole('button', { name: 'Cron' })).toBeNull()
    expect(row.getAttribute('aria-expanded')).toBe('true')
  })

  it('opens the fly-out on hover, and folds it when another row is hovered', async () => {
    setup({ nodes: canvas })
    openEdit()
    fireEvent.mouseEnter(button(/^Select by type/).parentElement as HTMLElement)
    expect(screen.getByRole('menu', { name: 'Select by type' })).toBeTruthy()
    // Hover alone leaves focus where it was.
    expect(document.activeElement).not.toBe(button('Cron'))

    fireEvent.mouseEnter(button(/^Undo/).parentElement as HTMLElement)
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Select by type' })).toBeNull())
  })

  it('opens the fly-out from the keyboard and focuses into it', () => {
    setup({ nodes: canvas })
    openEdit()
    fireEvent.keyDown(button(/^Select by type/), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(button('Command'))
    fireEvent.keyDown(button('Command'), { key: 'ArrowDown' })
    expect(document.activeElement).toBe(button('Cron'))
  })

  it('folds the fly-out back to its row on Escape or the left arrow', async () => {
    setup({ nodes: canvas })
    openEdit()
    const row = button(/^Select by type/)
    fireEvent.keyDown(row, { key: 'ArrowRight' })
    const onWindow = vi.fn()
    window.addEventListener('keydown', onWindow)
    fireEvent.keyDown(button('Command'), { key: 'Escape' })
    window.removeEventListener('keydown', onWindow)
    expect(onWindow).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Select by type' })).toBeNull())
    expect(document.activeElement).toBe(row)
    // The edit menu itself is still open.
    expect(button(/^Undo/)).toBeTruthy()

    fireEvent.keyDown(row, { key: 'ArrowRight' })
    fireEvent.keyDown(button('Command'), { key: 'ArrowLeft' })
    await waitFor(() => expect(screen.queryByRole('menu', { name: 'Select by type' })).toBeNull())
  })

  it('selects by name on Enter, and not on a blank query', () => {
    const h = setup({ nodes: canvas })
    openEdit()
    fireEvent.click(button(/^Select by name/))
    const input = screen.getByRole('textbox', { name: 'Select by name' })
    expect(document.activeElement).toBe(input)
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(h.edit.select).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: 'cro' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(h.edit.select).toHaveBeenCalledWith({ kind: 'name', query: 'cro' })
  })

  it('folds the name fly-out on Escape without closing the editor', async () => {
    setup({ nodes: canvas })
    openEdit()
    fireEvent.click(button(/^Select by name/))
    const onWindow = vi.fn()
    window.addEventListener('keydown', onWindow)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Select by name' }), { key: 'Escape' })
    window.removeEventListener('keydown', onWindow)
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Select by name' })).toBeNull(),
    )
    expect(onWindow).not.toHaveBeenCalled()
  })

  it('opts every row out of graph key handling', () => {
    setup({ nodes: canvas })
    openEdit()
    const rows = screen
      .getAllByRole('button')
      .filter((b) => /^(Undo|Cut|Delete)/.test(b.textContent ?? ''))
    expect(rows.length).toBe(3)
    for (const row of rows) expect(row.closest(`.${NO_GRAPH_KEYS}`)).not.toBeNull()
    for (const row of rows) expect(row.classList).toContain(NO_GRAPH_KEYS)
  })
})

describe('switching and dismissing', () => {
  // A real press is a pointerdown and then a click; fireEvent.click alone skips
  // the first half, which is what the dismissal listens to.
  const press = (el: Element) => {
    fireEvent.pointerDown(el)
    fireEvent.click(el)
  }

  it('opens edit in one click with the graph list open', () => {
    setup({ nodes: canvas })
    press(button(/Nightly/))
    expect(button(/^Weekly/)).toBeTruthy()
    press(button('Edit'))
    expect(button(/^Undo/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Weekly/ })).toBeNull()
  })

  it('opens the overflow menu in one click with edit open', () => {
    setup()
    press(button('Edit'))
    press(button('Graph actions'))
    expect(button('Rename')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it('closes a menu when its own button is pressed again', () => {
    setup()
    press(button('Edit'))
    press(button('Edit'))
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it('closes any open menu when add opens the quick-add list', () => {
    const h = setup()
    openEdit()
    fireEvent.click(button('Add'))
    expect(h.onAdd).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it('closes on a press outside, and lets that press carry on', () => {
    setup()
    openEdit()
    const canvas = document.createElement('div')
    document.body.appendChild(canvas)
    const seen = vi.fn((e: Event) => e.defaultPrevented)
    canvas.addEventListener('pointerdown', seen)
    const down = new Event('pointerdown', { bubbles: true, cancelable: true })
    act(() => void canvas.dispatchEvent(down))
    canvas.remove()

    expect(seen).toHaveBeenCalledOnce()
    expect(down.defaultPrevented).toBe(false)
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it('has no full-screen backdrop in front of the canvas', () => {
    setup()
    openEdit()
    expect(document.querySelector('.fixed.inset-0')).toBeNull()
  })

  it('stays open for a press inside the menu, on its row, or in a fly-out', () => {
    setup({ nodes: canvas })
    openEdit()
    fireEvent.pointerDown(button(/^Undo/))
    fireEvent.click(button(/^Select by type/))
    fireEvent.pointerDown(button('Cron'))
    expect(button(/^Undo/)).toBeTruthy()
    expect(button('Cron')).toBeTruthy()
  })

  it('closes on Escape before the tile does', () => {
    setup()
    openEdit()
    const onWindow = vi.fn()
    window.addEventListener('keydown', onWindow)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    window.removeEventListener('keydown', onWindow)
    expect(onWindow).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it('does not hijack Escape typed into the rename field', () => {
    setup()
    openOverflow()
    fireEvent.click(button('Rename'))
    fireEvent.keyDown(screen.getByLabelText('Graph name'), { key: 'Escape' })
    expect(button('Rename')).toBeTruthy()
  })
})

describe('menus fade out', () => {
  it('keeps the rows, hidden from the tree, while the exit plays, then drops them', async () => {
    setup()
    openEdit()
    fireEvent.click(button('Edit'))
    // Out of the accessibility tree at once, still in the document.
    expect(screen.queryByRole('button', { name: /^Undo/ })).toBeNull()
    expect(screen.getByText('Undo').closest('[aria-hidden="true"]')).not.toBeNull()
    await waitFor(() => expect(screen.queryByText('Undo')).toBeNull())
  })

  it('opens a new menu at once while the old one is still fading', () => {
    setup()
    openEdit()
    fireEvent.click(button('Graph actions'))
    expect(button('Rename')).toBeTruthy()
    expect(screen.getByText('Undo').closest('[aria-hidden="true"]')).not.toBeNull()
  })
})

describe('the overflow menu', () => {
  it('renames in a row of its own, committing on Enter', () => {
    const h = setup()
    openOverflow()
    fireEvent.click(button('Rename'))
    const input = screen.getByLabelText('Graph name') as HTMLInputElement
    expect(input.value).toBe('Nightly')
    fireEvent.change(input, { target: { value: '  Hourly  ' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(h.onRename).toHaveBeenCalledWith('Hourly')
    expect(screen.queryByRole('textbox', { name: 'Graph name' })).toBeNull()
  })

  it('does not rename to a blank or an unchanged name', () => {
    const h = setup()
    openOverflow()
    fireEvent.click(button('Rename'))
    const input = screen.getByLabelText('Graph name')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    openOverflow()
    fireEvent.click(button('Rename'))
    fireEvent.keyDown(screen.getByLabelText('Graph name'), { key: 'Enter' })
    expect(h.onRename).not.toHaveBeenCalled()
  })

  it('backs out of a rename on Escape and starts over on reopen', () => {
    const h = setup()
    openOverflow()
    fireEvent.click(button('Rename'))
    const onWindow = vi.fn()
    window.addEventListener('keydown', onWindow)
    fireEvent.change(screen.getByLabelText('Graph name'), { target: { value: 'half typed' } })
    fireEvent.keyDown(screen.getByLabelText('Graph name'), { key: 'Escape' })
    window.removeEventListener('keydown', onWindow)
    expect(onWindow).not.toHaveBeenCalled()
    expect(button('Rename')).toBeTruthy()
    expect(h.onRename).not.toHaveBeenCalled()
  })

  it('duplicates and deletes the graph', () => {
    const h = setup()
    openOverflow()
    fireEvent.click(button('Duplicate graph'))
    openOverflow()
    fireEvent.click(button('Delete graph'))
    expect(h.onDuplicateGraph).toHaveBeenCalledOnce()
    expect(h.onDeleteGraph).toHaveBeenCalledOnce()
  })

  it('disables duplicate and delete before the graph exists', () => {
    setup({ graphId: '', graphName: 'New graph' })
    openOverflow()
    expect(button('Duplicate graph').disabled).toBe(true)
    expect(button('Delete graph').disabled).toBe(true)
    expect(button('Rename').disabled).toBe(false)
  })

  it('holds no save row, which is on the bar', () => {
    setup()
    openOverflow()
    expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(1)
  })

  it('has no export or import rows yet', () => {
    setup()
    openOverflow()
    expect(screen.queryByRole('button', { name: /export|import/i })).toBeNull()
  })
})

describe('the warnings list', () => {
  const STOP = 'Stops the server with no warning to players: RCON is not confirmed.'
  const GRAPH_WIDE = 'This graph has no trigger.'
  const warnings = [
    { nodeId: 'a', text: STOP },
    { nodeId: 'c', text: 'Cron is odd.' },
    { nodeId: '', text: GRAPH_WIDE },
  ] as models.GraphWarning[]
  const openList = () => fireEvent.click(button('3 warnings'))

  it('opens from the count, below it, rather than raising the bubble', () => {
    setup({ nodes: canvas, warnings })
    expect(screen.queryByText(GRAPH_WIDE)).toBeNull()
    openList()
    expect(screen.getByText(GRAPH_WIDE)).toBeTruthy()
    expect(button('3 warnings').getAttribute('aria-expanded')).toBe('true')
  })

  it('lists each warning under the label of its block', () => {
    setup({ nodes: canvas, warnings })
    openList()
    const row = screen.getByText(STOP).closest('button') as HTMLElement
    expect(within(row).getByText('Command')).toBeTruthy()
    const cron = screen.getByText('Cron is odd.').closest('button') as HTMLElement
    expect(within(cron).getByText('Cron')).toBeTruthy()
  })

  it('lists a graph-wide warning with no block, and nothing to click', () => {
    setup({ nodes: canvas, warnings })
    openList()
    const text = screen.getByText(GRAPH_WIDE)
    expect(text.closest('button')).toBeNull()
    expect(text.parentElement?.children).toHaveLength(1)
  })

  it('reads a warning for a block no longer on the canvas as graph-wide', () => {
    setup({ nodes: [], warnings: warn('gone', STOP) })
    fireEvent.click(button('1 warning'))
    expect(screen.getByText(STOP).closest('button')).toBeNull()
  })

  it('selects the block, and closes, when its row is picked', () => {
    const h = setup({ nodes: canvas, warnings })
    openList()
    fireEvent.click(screen.getByText('Cron is odd.'))
    expect(h.onSelectNode).toHaveBeenCalledWith('c')
    expect(button('3 warnings').getAttribute('aria-expanded')).toBe('false')
  })

  it('does not stay open once the last warning is gone', () => {
    const props = { ...BASE, ...handlers(), nodes: canvas, warnings }
    const { rerender } = render(<Toolbar {...props} />)
    fireEvent.click(button('3 warnings'))
    rerender(<Toolbar {...props} warnings={[]} />)
    rerender(<Toolbar {...props} warnings={warnings} />)
    expect(button('3 warnings').getAttribute('aria-expanded')).toBe('false')
  })
})
