import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesDialog } from './UnsavedChangesDialog'

afterEach(cleanup)

const dialog = (open: boolean, onCancel = () => {}) => (
  <UnsavedChangesDialog
    open={open}
    saving={false}
    onCancel={onCancel}
    onDiscard={() => {}}
    onSaveAndContinue={() => {}}
  />
)

describe('UnsavedChangesDialog', () => {
  it('renders nothing while closed', () => {
    render(dialog(false))
    expect(screen.queryByText('Unsaved changes')).toBeNull()
  })

  it('fades out inert before it unmounts', async () => {
    const { rerender } = render(dialog(true))
    rerender(dialog(false))

    const overlay = screen.getByRole('dialog').parentElement
    await waitFor(() => expect(overlay?.hasAttribute('inert')).toBe(true))
    await waitFor(() => expect(screen.queryByText('Unsaved changes')).toBeNull())
  })

  it('leaves out Discard when the caller gives no way to discard', () => {
    render(
      <UnsavedChangesDialog open saving={false} onCancel={() => {}} onSaveAndContinue={() => {}} />,
    )
    expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Save & continue' })).toBeTruthy()
  })

  it('stops answering Escape once it is closing', () => {
    const onCancel = vi.fn()
    const { rerender } = render(dialog(true, onCancel))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)

    rerender(dialog(false, onCancel))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
