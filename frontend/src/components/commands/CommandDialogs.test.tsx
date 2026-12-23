import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { act, render, screen, cleanup, fireEvent } from '@testing-library/react'
import { KickBanDialog, LifecycleConfirmDialog } from './CommandDialogs'
import { pageMs } from '../../hooks/usePageFade'
import { declaredLayer } from '../../lib/layers'

afterEach(cleanup)

// The bug behind #257: the compact quick-commands panel sits in a grid tile
// that react-grid-layout positions with a transform, and a transformed
// ancestor is the containing block for `fixed`, so a Stop confirm raised
// from the grid covered the tile's own box rather than the window. Measured
// in the demo: a 1224x456 backdrop on a 1440x900 viewport. Both halves have
// to hold: the portal gets each dialog out of the tile, and z-dialog is what
// orders it above the maximize overlay and the panel that raised it.
describe('command dialogs', () => {
  it('raises the lifecycle confirm outside the tile, on the dialog layer', () => {
    const { container } = render(
      <LifecycleConfirmDialog
        action="force-stop"
        busy={false}
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    )
    const overlay = screen.getByRole('button', { name: 'Cancel' }).closest('.fixed')
    expect(overlay).not.toBeNull()
    expect(container.contains(overlay)).toBe(false)
    expect(declaredLayer(overlay?.className ?? '')).toBe('dialog')
  })

  it('raises the kick dialog outside the tile, on the dialog layer', () => {
    const { container } = render(
      <KickBanDialog type="kick" onCancel={() => {}} onSubmit={() => {}} />,
    )
    const overlay = screen.getByLabelText('Player name').closest('.fixed')
    expect(overlay).not.toBeNull()
    expect(container.contains(overlay)).toBe(false)
    expect(declaredLayer(overlay?.className ?? '')).toBe('dialog')
  })
})

// Closing keeps the dialog up, inert, for the fade (components/ui/Dialog.tsx)
// and unmounts it afterwards.
describe('command dialogs closing', () => {
  const kick = (type: 'kick' | 'ban' | null) => (
    <KickBanDialog type={type} onCancel={() => {}} onSubmit={() => {}} />
  )
  const nameField = () => screen.getByLabelText('Player name') as HTMLInputElement

  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('plays the fade before the kick dialog unmounts', () => {
    const { rerender } = render(kick('kick'))
    rerender(kick(null))

    expect(nameField().closest('.fixed')?.hasAttribute('inert')).toBe(true)

    act(() => {
      vi.advanceTimersByTime(pageMs() + 10)
    })
    expect(screen.queryByLabelText('Player name')).toBeNull()
  })

  it('still draws the confirm it was closed from during the fade', () => {
    const confirm = (action: 'force-stop' | null) => (
      <LifecycleConfirmDialog
        action={action}
        busy={false}
        onCancel={() => {}}
        onConfirm={() => {}}
      />
    )
    const { rerender } = render(confirm('force-stop'))
    rerender(confirm(null))
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy()
  })

  it('opens with empty fields again after a full fade', () => {
    const { rerender } = render(kick('ban'))
    fireEvent.change(nameField(), { target: { value: 'Steve' } })
    rerender(kick(null))
    act(() => {
      vi.advanceTimersByTime(pageMs() + 10)
    })

    rerender(kick('ban'))
    expect(nameField().value).toBe('')
  })
})
