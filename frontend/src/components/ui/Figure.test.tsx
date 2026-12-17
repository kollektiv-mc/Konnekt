import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { Figure } from './Figure'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup
// afterEach and a previous test's DOM would still be mounted.
afterEach(cleanup)

describe('Figure', () => {
  it('sets the value over its label', () => {
    const { container } = render(<Figure label="TPS" value="19.8" />)
    const [value, label] = Array.from(container.firstElementChild!.children)
    expect(value.textContent).toBe('19.8')
    expect(label.textContent).toBe('TPS')
  })

  // A figure that changes in place must not move its neighbours, and the
  // font's tabular point is too wide, so only the digits are fixed-width.
  it('keeps the digits one width and leaves the point alone', () => {
    render(<Figure label="TPS" value="19.8" />)
    expect(screen.getByText('19').className).toContain('tabular-nums')
    expect(screen.getByText('8').className).toContain('tabular-nums')
  })

  it('takes a tone for the value', () => {
    const { container } = render(<Figure label="TPS" value="12.1" valueClass="text-warning" />)
    expect(container.querySelector('.text-warning')?.textContent).toBe('12.1')
  })
})
