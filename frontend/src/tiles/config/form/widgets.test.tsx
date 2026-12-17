import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { JsonField, NumberField, TextField } from './widgets'
import type { ConfigField } from './inferType'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

const field: ConfigField = {
  path: ['server', 'serverId'],
  label: 'Server id',
  type: 'number',
  value: -1534567890,
}

function setAndBlur(value: string) {
  const input = screen.getByRole('spinbutton')
  fireEvent.change(input, { target: { value } })
  fireEvent.blur(input)
  return input as HTMLInputElement
}

describe('NumberField', () => {
  it('commits a typed number', () => {
    const onChange = vi.fn()
    render(<NumberField field={field} onChange={onChange} />)
    setAndBlur('-7')
    expect(onChange).toHaveBeenCalledWith(-7)
  })

  // A type="number" input reports '' for an emptied field and for text it
  // cannot read, and Number('') is 0, so both used to save the value as 0.
  it('restores the value instead of committing 0 for an empty field', () => {
    const onChange = vi.fn()
    render(<NumberField field={field} onChange={onChange} />)
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '12' } })
    const input = setAndBlur('')
    expect(onChange).not.toHaveBeenCalled()
    expect(input.value).toBe('-1534567890')
  })

  it('clamps to the field maximum', () => {
    const onChange = vi.fn()
    render(<NumberField field={{ ...field, max: 10 }} onChange={onChange} />)
    setAndBlur('99')
    expect(onChange).toHaveBeenCalledWith(10)
  })
})

describe('TextField', () => {
  const text: ConfigField = { path: ['k'], label: 'Key', type: 'string', value: 'a' }

  it('follows the file when its value changes', () => {
    const { rerender } = render(<TextField field={text} onChange={() => {}} />)
    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'typed' } })
    rerender(<TextField field={{ ...text, value: 'b' }} onChange={() => {}} />)
    expect((screen.getByLabelText('Key') as HTMLInputElement).value).toBe('b')
  })

  it('commits on Enter', () => {
    const onChange = vi.fn()
    render(<TextField field={text} onChange={onChange} />)
    const input = screen.getByLabelText('Key')
    fireEvent.change(input, { target: { value: 'z' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onChange).toHaveBeenCalledWith('z')
  })
})

describe('JsonField', () => {
  const json: ConfigField = {
    path: ['roles'],
    label: 'Roles',
    type: 'json',
    value: '[\n  {\n    "id": "visitor"\n  }\n]',
  }

  function setAndBlur(value: string) {
    const box = screen.getByLabelText('Roles')
    fireEvent.change(box, { target: { value } })
    fireEvent.blur(box)
    return box
  }

  // #929: committing the text saved the list into the file as one string.
  it('commits the parsed value, not the text', () => {
    const onChange = vi.fn()
    render(<JsonField field={json} onChange={onChange} />)
    setAndBlur('[{"id": "builder"}]')
    expect(onChange).toHaveBeenCalledWith([{ id: 'builder' }])
  })

  it('keeps invalid JSON out of the file', () => {
    const onChange = vi.fn()
    render(<JsonField field={json} onChange={onChange} />)
    const box = setAndBlur('[{"id": ')
    expect(onChange).not.toHaveBeenCalled()
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Not valid JSON')).toBeTruthy()
  })

  it('commits nothing when left unchanged', () => {
    const onChange = vi.fn()
    render(<JsonField field={json} onChange={onChange} />)
    fireEvent.blur(screen.getByLabelText('Roles'))
    expect(onChange).not.toHaveBeenCalled()
  })
})
