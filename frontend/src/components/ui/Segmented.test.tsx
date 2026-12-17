import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { Segmented } from './Segmented'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

const OPTIONS = [
  { value: 'a' as const, label: 'Alpha' },
  { value: 'b' as const, label: 'Beta' },
  { value: 'c' as const, label: 'Gamma', disabled: true },
]

const seg = (name: string) => screen.getByRole('tab', { name })

describe('Segmented', () => {
  it('marks the chosen segment and offers hover to the others', () => {
    render(<Segmented options={OPTIONS} value="a" onChange={() => {}} />)

    expect(seg('Alpha').getAttribute('aria-selected')).toBe('true')
    expect(seg('Beta').getAttribute('aria-selected')).toBe('false')
    expect(seg('Alpha').className).toContain('bg-active-surface')
    expect(seg('Alpha').className).not.toContain('hover:')
    expect(seg('Beta').className).toContain('hover:text-text-primary')
  })

  it('renders a disabled option unclickable, with no hover to imply otherwise', () => {
    const onChange = vi.fn()
    render(<Segmented options={OPTIONS} value="a" onChange={onChange} />)

    const disabled = seg('Gamma')
    expect(disabled.hasAttribute('disabled')).toBe(true)
    expect(disabled.className).toContain('enabled:hover:')
    expect(disabled.className).not.toContain(' hover:')

    fireEvent.click(disabled)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('still selects an enabled option', () => {
    const onChange = vi.fn()
    render(<Segmented options={OPTIONS} value="a" onChange={onChange} />)

    fireEvent.click(seg('Beta'))
    expect(onChange).toHaveBeenCalledWith('b')
  })

  it('names the strip for assistive tech', () => {
    render(<Segmented options={OPTIONS} value="a" onChange={() => {}} label="Mode" />)

    expect(screen.getByRole('tablist', { name: 'Mode' })).toBeTruthy()
  })
})
