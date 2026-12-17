import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { SwitchState, Toggle } from './Toggle'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

describe('Toggle', () => {
  it('reports the opposite of its state on click', () => {
    const onChange = vi.fn()
    const { rerender } = render(<Toggle checked={false} onChange={onChange} label="Whitelist" />)
    const sw = screen.getByRole('switch', { name: 'Whitelist' })
    expect(sw.getAttribute('aria-checked')).toBe('false')

    fireEvent.click(sw)
    expect(onChange).toHaveBeenLastCalledWith(true)

    rerender(<Toggle checked onChange={onChange} label="Whitelist" />)
    expect(sw.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(sw)
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('is grey when on, never accent', () => {
    render(<Toggle checked onChange={() => {}} label="On" />)
    const cls = screen.getByRole('switch').className
    expect(cls).toContain('bg-text-secondary')
    expect(cls).not.toContain('bg-accent')
  })

  it('does nothing while disabled', () => {
    const onChange = vi.fn()
    render(<Toggle checked={false} onChange={onChange} disabled label="Off" />)
    fireEvent.click(screen.getByRole('switch'))
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('SwitchState', () => {
  // Both words stay laid out, so the cell is as wide as the longer one either way.
  it('hides the other word without removing it', () => {
    const { rerender } = render(<SwitchState on />)
    expect(screen.getByText('On').className).not.toContain('invisible')
    expect(screen.getByText('Off').className).toContain('invisible')
    rerender(<SwitchState on={false} />)
    expect(screen.getByText('On').className).toContain('invisible')
    expect(screen.getByText('Off').className).not.toContain('invisible')
  })
})
