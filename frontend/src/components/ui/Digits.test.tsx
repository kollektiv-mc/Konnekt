import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { Digits } from './Digits'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

describe('Digits', () => {
  it('sets only the digit runs tabular, so the decimal point keeps its width', () => {
    const { container } = render(<Digits text="4.35 GB" />)
    const tabular = [...container.querySelectorAll('.tabular-nums')].map((e) => e.textContent)
    expect(tabular).toEqual(['4', '35'])
    expect(container.textContent).toBe('4.35 GB')
  })

  it('renders text without digits as it is', () => {
    const { container } = render(<Digits text="Offline" />)
    expect(container.querySelector('.tabular-nums')).toBeNull()
    expect(container.textContent).toBe('Offline')
  })
})
