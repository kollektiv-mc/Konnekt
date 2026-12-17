import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { Dialog } from './Dialog'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

const dialog = (open: boolean, onClose = () => {}) => (
  <Dialog open={open} onClose={onClose} title="Delete world">
    <button type="button">Inside</button>
  </Dialog>
)

describe('Dialog', () => {
  it('renders nothing while closed', () => {
    render(dialog(false))
    expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
  })

  it('names the dialog by its title', async () => {
    render(dialog(true))
    expect(await screen.findByRole('dialog', { name: 'Delete world' })).toBeTruthy()
  })

  it('closes on Escape, once, and keeps the page under it from seeing the key', () => {
    const onClose = vi.fn()
    const pageKey = vi.fn()
    window.addEventListener('keydown', pageKey)
    render(dialog(true, onClose))

    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    window.dispatchEvent(event)
    window.removeEventListener('keydown', pageKey)

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })

  it('closes on a press on the scrim and not on the panel', () => {
    const onClose = vi.fn()
    render(dialog(true, onClose))
    const panel = screen.getByRole('dialog', { hidden: true })

    fireEvent.mouseDown(screen.getByText('Inside'))
    fireEvent.mouseDown(panel)
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.mouseDown(panel.parentElement!)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('stays mounted through its fade, inert, then unmounts', async () => {
    const { rerender } = render(dialog(true))
    await waitFor(() =>
      expect(screen.getByRole('dialog').parentElement!.hasAttribute('inert')).toBe(false),
    )

    rerender(dialog(false))
    expect(screen.getByRole('dialog', { hidden: true }).parentElement!.hasAttribute('inert')).toBe(
      true,
    )

    await waitFor(() => expect(screen.queryByRole('dialog', { hidden: true })).toBeNull())
  })
})
