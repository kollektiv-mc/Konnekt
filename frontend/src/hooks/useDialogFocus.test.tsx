import { cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useDialogFocus } from './useDialogFocus'

function Probe() {
  const root = useRef<HTMLDivElement>(null)
  useDialogFocus(root, 'input', 'k')
  return (
    <div role="dialog" tabIndex={-1} ref={root}>
      <input aria-label="Name" />
    </div>
  )
}

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

describe('useDialogFocus', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('focuses the field on a desktop window', async () => {
    const { getByLabelText } = render(<Probe />)
    await frames()
    await frames()
    expect(document.activeElement).toBe(getByLabelText('Name'))
  })

  it('focuses the dialog, not the field, on a phone', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { getByRole } = render(<Probe />)
    await frames()
    await frames()
    expect(document.activeElement).toBe(getByRole('dialog'))
  })
})
