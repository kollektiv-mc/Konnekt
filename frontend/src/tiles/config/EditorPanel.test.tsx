import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import type { ConfigFile } from '../../types'
import { EditorPanel, FORM_MAX_CHARS } from './EditorPanel'

// CodeMirror needs layout jsdom does not have; only the view choice is under test.
vi.mock('@uiw/react-codemirror', () => ({ default: () => <div data-testid="raw-editor" /> }))

afterEach(cleanup)

const jsonFile: ConfigFile = {
  relPath: 'config/hull.json',
  name: 'hull.json',
  category: 'mods',
  source: '',
  format: 'json',
  sizeBytes: 0,
  modified: 0,
}

function renderPanel(content: string) {
  render(
    <EditorPanel
      file={jsonFile}
      content={content}
      original={content}
      onChange={() => {}}
      isDirty={false}
      loading={false}
      saving={false}
      saveError={null}
      isRunning={false}
      onSave={() => {}}
      onRevert={() => {}}
      onRestart={() => {}}
    />,
  )
}

// A 10 MB file in the form view rendered about 100,000 elements and held the
// main thread for as long as it was open (#767).
describe('the config editor form view size cap', () => {
  it('offers the form view for a small JSON object', () => {
    renderPanel('{"a": 1}')
    expect(screen.getByRole('tab', { name: 'Form' })).toBeTruthy()
    expect(screen.queryByTestId('raw-editor')).toBeNull()
  })

  it('opens a file over the cap in the raw editor only', () => {
    const big = JSON.stringify({ blob: 'x'.repeat(FORM_MAX_CHARS) })
    renderPanel(big)
    expect(screen.getByText('Raw only')).toBeTruthy()
    expect(screen.queryByRole('tab', { name: 'Form' })).toBeNull()
    expect(screen.getByTestId('raw-editor')).toBeTruthy()
  })
})

// Typing is simulated by rerendering with the new text, as the tile does.
describe('the config editor view choice while typing', () => {
  const other: ConfigFile = { ...jsonFile, relPath: 'config/other.json', name: 'other.json' }
  const panel = (content: string, file: ConfigFile = jsonFile) => (
    <EditorPanel
      file={file}
      content={content}
      original={content}
      onChange={() => {}}
      isDirty={false}
      loading={false}
      saving={false}
      saveError={null}
      isRunning={false}
      onSave={() => {}}
      onRevert={() => {}}
      onRestart={() => {}}
    />
  )
  const sized = (n: number) => JSON.stringify({ k: 'x'.repeat(n - 8) })

  it('stays in form view when typing pushes it past the cap', () => {
    const { rerender } = render(panel(sized(FORM_MAX_CHARS - 10)))
    expect(screen.queryByTestId('raw-editor')).toBeNull()
    rerender(panel(sized(FORM_MAX_CHARS + 20)))
    expect(screen.queryByTestId('raw-editor')).toBeNull()
    expect(screen.getByRole('tab', { name: 'Form' })).toBeTruthy()
  })

  it('keeps a raw choice when the text becomes parseable again', () => {
    const { rerender } = render(panel('{"a": 1}'))
    fireEvent.click(screen.getByRole('tab', { name: 'File' }))
    rerender(panel('{"a": 1,'))
    expect(screen.getByText('Raw only')).toBeTruthy()
    rerender(panel('{"a": 12}'))
    expect(screen.getByTestId('raw-editor')).toBeTruthy()
  })

  it('resets to form when another file is opened', () => {
    const { rerender } = render(panel('{"a": 1}'))
    fireEvent.click(screen.getByRole('tab', { name: 'File' }))
    expect(screen.getByTestId('raw-editor')).toBeTruthy()
    rerender(panel('{"b": 2}', other))
    expect(screen.queryByTestId('raw-editor')).toBeNull()
  })

  it('opens a file loaded over the cap in raw only', () => {
    const { rerender } = render(panel(''))
    rerender(panel(sized(FORM_MAX_CHARS + 20), other))
    expect(screen.getByText('Raw only')).toBeTruthy()
    expect(screen.getByTestId('raw-editor')).toBeTruthy()
  })
})

describe('the config editor top row', () => {
  const props = {
    file: jsonFile,
    content: '{"a": 2}',
    original: '{"a": 1}',
    onChange: () => {},
    loading: false,
    saving: false,
    saveError: null,
    onSave: () => {},
    onRevert: () => {},
    onRestart: () => {},
  }

  it('counts the unsaved changes and offers Discard', () => {
    render(<EditorPanel {...props} isDirty isRunning={false} />)
    expect(screen.getByText('1 unsaved change')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Discard' })).toBeTruthy()
  })

  it('offers Restart only while running with unsaved changes', () => {
    const { rerender } = render(<EditorPanel {...props} isDirty isRunning />)
    expect(screen.getByRole('button', { name: 'Restart' })).toBeTruthy()
    expect(screen.getByText('Applies after restart')).toBeTruthy()
    rerender(<EditorPanel {...props} isDirty={false} isRunning />)
    expect(screen.queryByRole('button', { name: 'Restart' })).toBeNull()
  })

  it('disables Save for a clean file', () => {
    render(<EditorPanel {...props} isDirty={false} isRunning={false} />)
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
