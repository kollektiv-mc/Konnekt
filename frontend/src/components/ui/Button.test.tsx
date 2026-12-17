import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { Button } from './Button'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

describe('Button', () => {
  it('does not submit a form unless told to', () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    render(
      <form onSubmit={onSubmit}>
        <Button>Cancel</Button>
        <Button type="submit">Save</Button>
      </form>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onSubmit).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('is neutral unless a variant says otherwise', () => {
    render(
      <>
        <Button>Plain</Button>
        <Button variant="accent">Main</Button>
      </>,
    )
    expect(screen.getByRole('button', { name: 'Plain' }).className).toContain('bg-hover')
    expect(screen.getByRole('button', { name: 'Main' }).className).toContain('bg-accent')
  })

  it('takes the caller classes after its own', () => {
    render(<Button className="flex-1">Wide</Button>)
    expect(screen.getByRole('button').className).toContain('flex-1')
  })
})
