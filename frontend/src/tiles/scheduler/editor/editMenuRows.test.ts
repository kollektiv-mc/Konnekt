import { describe, it, expect, vi } from 'vitest'
import {
  editMenuRows,
  nodeMenuRows,
  type EditMenuActions,
  type EditMenuState,
} from './editMenuRows'

const actions: EditMenuActions = {
  undo: vi.fn(),
  redo: vi.fn(),
  cut: vi.fn(),
  copy: vi.fn(),
  duplicate: vi.fn(),
  paste: vi.fn(),
  deleteSelected: vi.fn(),
  select: vi.fn(),
  openDocs: vi.fn(),
}

const state = (over: Partial<EditMenuState> = {}): EditMenuState => ({
  canUndo: true,
  canRedo: true,
  canPaste: false,
  hasNodeSelection: true,
  deleteCount: 1,
  hasNodes: true,
  types: [{ blockType: 'action.command', label: 'Command' }],
  docsBlockType: 'action.command',
  ...over,
})

const label = (s: EditMenuState, id: string) =>
  (editMenuRows(s, actions).find((r) => r.id === id) as { label: string }).label

describe('the delete row', () => {
  it('says Delete for one thing', () => {
    expect(label(state({ deleteCount: 1 }), 'delete')).toBe('Delete')
  })

  it('says how many for several', () => {
    expect(label(state({ deleteCount: 3 }), 'delete')).toBe('Delete 3')
  })
})

describe('nodeMenuRows', () => {
  const ids = (canPaste: boolean) =>
    nodeMenuRows(editMenuRows(state({ canPaste }), actions), { canPaste }).map((r) => r.id)

  it('keeps the selection rows, with lines before two', () => {
    expect(ids(true)).toEqual([
      'cut',
      'copy',
      'duplicate',
      'paste',
      'delete',
      'd-select-type',
      'select-type',
      'd-docs',
      'docs',
    ])
  })

  it('leaves paste out while nothing is copied', () => {
    expect(ids(false)).not.toContain('paste')
  })

  it('leaves out what belongs to the whole canvas', () => {
    const all = ids(true)
    for (const id of ['undo', 'redo', 'select-all', 'select-name']) expect(all).not.toContain(id)
  })
})
