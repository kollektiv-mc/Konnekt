import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { models } from '../../../../wailsjs/go/models'
import { BlockPalette, PaletteToggle } from './BlockPalette'
import { useSettingsStore } from '../../../stores/useSettingsStore'

vi.mock('../../../../wailsjs/go/main/App')
vi.mock('../../../../wailsjs/runtime/runtime', () => ({
  BrowserOpenURL: vi.fn(),
  EventsOn: vi.fn(() => () => {}),
}))

afterEach(cleanup)

const defs = [
  { id: 'action.command', category: 'action', label: 'Command', description: 'x' },
] as unknown as models.BlockDef[]

const grouped = [
  { id: 'action.command', category: 'action', label: 'Command', description: 'x' },
  {
    id: 'action.dhA',
    category: 'action',
    label: 'DH A',
    description: 'a',
    group: 'Distant Horizons',
  },
  { id: 'action.upload', category: 'action', label: 'Upload', description: 'u' },
  {
    id: 'action.dhB',
    category: 'action',
    label: 'DH B',
    description: 'b',
    group: 'Distant Horizons',
  },
] as unknown as models.BlockDef[]

const update = vi.fn(() => Promise.resolve())

function setCollapsed(collapsed: boolean, openGroups: Record<string, boolean> = {}) {
  useSettingsStore.setState({
    settings: {
      ...useSettingsStore.getState().settings,
      schedulerPaletteCollapsed: collapsed,
      schedulerPaletteClosedCategories: {},
      schedulerPaletteOpenGroups: openGroups,
    },
    update,
  })
}

describe('the block browser toggle', () => {
  beforeEach(() => update.mockClear())

  it('opens a closed browser', () => {
    setCollapsed(true)
    render(<PaletteToggle />)

    const toggle = screen.getByRole('button', { name: 'Open blocks' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(update).toHaveBeenCalledWith({ schedulerPaletteCollapsed: false })
  })

  it('is not drawn while the crate is open', () => {
    setCollapsed(false)
    render(<PaletteToggle />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('the block browser', () => {
  beforeEach(() => update.mockClear())

  it('closes from its own header', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={defs} onAdd={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close blocks' }))
    expect(update).toHaveBeenCalledWith({ schedulerPaletteCollapsed: true })
  })

  it('is gone while closed', () => {
    setCollapsed(true)
    const { container } = render(<BlockPalette blockDefs={defs} onAdd={() => {}} />)
    expect(container.firstChild).toBeNull()
  })

  it('names itself Blocks, with a search field', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={defs} onAdd={() => {}} />)
    expect(screen.getByRole('complementary', { name: 'Blocks' })).toBeTruthy()
    expect(screen.getByLabelText('Search blocks')).toBeTruthy()
  })

  it('labels each category in the plural', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={defs} onAdd={() => {}} />)
    expect(screen.getByRole('button', { name: /^Actions/ })).toBeTruthy()
  })
})

describe('searching the block browser', () => {
  const find = (value: string) =>
    fireEvent.change(screen.getByLabelText('Search blocks'), { target: { value } })

  it('keeps the blocks whose label matches and drops the rest', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={grouped} onAdd={() => {}} />)
    find('upl')
    expect(screen.getByText('Upload')).toBeTruthy()
    expect(screen.queryByText('Command')).toBeNull()
  })

  it('matches on the group name and opens the group', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={grouped} onAdd={() => {}} />)
    find('distant')
    expect(screen.queryByText('Command')).toBeNull()
    expect(screen.getAllByText(/^DH [AB]$/)).toHaveLength(2)
  })

  it('opens a category that was closed', () => {
    setCollapsed(false)
    useSettingsStore.setState({
      settings: {
        ...useSettingsStore.getState().settings,
        schedulerPaletteClosedCategories: { action: true },
      },
    })
    render(<BlockPalette blockDefs={defs} onAdd={() => {}} />)
    expect(screen.queryByText('Command')).toBeNull()
    find('comm')
    expect(screen.getByText('Command')).toBeTruthy()
  })

  it('says so when nothing matches', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={defs} onAdd={() => {}} />)
    find('zzz')
    expect(screen.getByText('No blocks')).toBeTruthy()
  })
})

describe('block groups in the palette', () => {
  beforeEach(() => update.mockClear())

  it('shows a group as one collapsed row, with the other blocks as they were', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={grouped} onAdd={() => {}} />)

    expect(
      screen.getByRole('button', { name: /Distant Horizons/ }).getAttribute('aria-expanded'),
    ).toBe('false')
    expect(screen.queryByText('DH A')).toBeNull()
    expect(screen.getByText('Command')).toBeTruthy()
    expect(screen.getByText('Upload')).toBeTruthy()
  })

  it('opens a group by its category-scoped key', () => {
    setCollapsed(false)
    render(<BlockPalette blockDefs={grouped} onAdd={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: /Distant Horizons/ }))
    expect(update).toHaveBeenCalledWith({
      schedulerPaletteOpenGroups: { 'action/Distant Horizons': true },
    })
  })

  it('lists the members of an open group, and adds one on click', () => {
    setCollapsed(false, { 'action/Distant Horizons': true })
    const onAdd = vi.fn()
    render(<BlockPalette blockDefs={grouped} onAdd={onAdd} />)

    expect(screen.getByText('DH A')).toBeTruthy()
    fireEvent.click(screen.getByText('DH B'))
    expect(onAdd).toHaveBeenCalledWith(grouped[3])
  })

  it('drags a grouped block by its own type id', () => {
    setCollapsed(false, { 'action/Distant Horizons': true })
    render(<BlockPalette blockDefs={grouped} onAdd={() => {}} />)

    const setData = vi.fn()
    fireEvent.dragStart(screen.getByText('DH A'), { dataTransfer: { setData } })
    expect(setData).toHaveBeenCalledWith('blockType', 'action.dhA')
  })
})
