import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { models } from '../../../../wailsjs/go/models'
import { QuickAddMenu } from './QuickAddMenu'

afterEach(cleanup)

const defs = [
  { id: 'trigger.cron', category: 'trigger', label: 'Cron', description: 'c' },
  { id: 'action.command', category: 'action', label: 'Command', description: 'x' },
  {
    id: 'action.dhA',
    category: 'action',
    label: 'DH A',
    description: 'a',
    group: 'Distant Horizons',
  },
  {
    id: 'action.dhB',
    category: 'action',
    label: 'DH B',
    description: 'b',
    group: 'Distant Horizons',
  },
] as unknown as models.BlockDef[]

function open(onPick = vi.fn(), search = false) {
  render(
    <QuickAddMenu
      blockDefs={defs}
      screenPos={{ x: 10, y: 10 }}
      onPick={onPick}
      onClose={() => {}}
      search={search}
    />,
  )
  return onPick
}

describe('block groups in the quick-add menu', () => {
  it('shows a group as one row in the category fly-out', () => {
    open()
    fireEvent.mouseEnter(screen.getByText('Action'))

    expect(screen.getByText('Command')).toBeTruthy()
    expect(screen.getByText('Distant Horizons')).toBeTruthy()
    expect(screen.queryByText('DH A')).toBeNull()
  })

  it('opens the group beside the fly-out on hover, and picks from it', () => {
    const onPick = open()
    fireEvent.mouseEnter(screen.getByText('Action'))
    fireEvent.mouseEnter(screen.getByText('Distant Horizons'))

    expect(screen.getByText('DH A')).toBeTruthy()
    fireEvent.click(screen.getByText('DH B'))
    expect(onPick).toHaveBeenCalledWith(defs[3])
  })

  it('closes the group when the pointer moves to a plain block', () => {
    open()
    fireEvent.mouseEnter(screen.getByText('Action'))
    fireEvent.mouseEnter(screen.getByText('Distant Horizons'))
    fireEvent.mouseEnter(screen.getByText('Command'))

    expect(screen.queryByText('DH A')).toBeNull()
  })

  it('keeps the group closed after hopping to another category and back', () => {
    open()
    fireEvent.mouseEnter(screen.getByText('Action'))
    fireEvent.mouseEnter(screen.getByText('Distant Horizons'))
    fireEvent.mouseEnter(screen.getByText('Trigger'))
    fireEvent.mouseEnter(screen.getByText('Action'))

    expect(screen.queryByText('DH A')).toBeNull()
  })

  it('finds a grouped block directly in search', () => {
    open(vi.fn(), true)
    fireEvent.change(screen.getByLabelText('Search blocks'), { target: { value: 'dh a' } })

    expect(screen.getByText('DH A')).toBeTruthy()
    expect(screen.queryByText('DH B')).toBeNull()
  })

  it('matches a search on the group name', () => {
    open(vi.fn(), true)
    fireEvent.change(screen.getByLabelText('Search blocks'), { target: { value: 'distant' } })

    expect(screen.getByText('DH A')).toBeTruthy()
    expect(screen.getByText('DH B')).toBeTruthy()
    expect(screen.queryByText('Command')).toBeNull()
  })
})

describe('searching the quick-add menu', () => {
  it('shows no search field until the menu is asked for one', () => {
    open()
    expect(screen.queryByLabelText('Search blocks')).toBeNull()
  })

  it('shows the field at once when asked', () => {
    open(vi.fn(), true)
    expect(screen.getByLabelText('Search blocks')).toBeTruthy()
  })

  it('brings the field up with the first key typed', () => {
    open()
    fireEvent.keyDown(window, { key: 'c' })
    const field = screen.getByLabelText('Search blocks') as HTMLInputElement
    expect(field.value).toBe('c')
    // The field takes focus, so the next keys are typed into it.
    expect(document.activeElement).toBe(field)
    fireEvent.change(field, { target: { value: 'cr' } })
    expect(screen.getByText('Cron')).toBeTruthy()
    expect(screen.queryByText('Command')).toBeNull()
  })

  it('ignores a key held with Ctrl', () => {
    open()
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true })
    expect(screen.queryByLabelText('Search blocks')).toBeNull()
  })

  it('picks the highlighted result on Enter', () => {
    const onPick = open()
    fireEvent.keyDown(window, { key: 'c' })
    fireEvent.change(screen.getByLabelText('Search blocks'), { target: { value: 'com' } })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(onPick).toHaveBeenCalledWith(defs[1])
  })

  it('says so when nothing matches', () => {
    open(vi.fn(), true)
    fireEvent.change(screen.getByLabelText('Search blocks'), { target: { value: 'zzz' } })
    expect(screen.getByText('No blocks')).toBeTruthy()
  })
})
