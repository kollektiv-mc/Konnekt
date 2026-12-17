import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react'
import type { RemoteClient } from '../lib/remoteRuntime'
import { cancelStepUp, submitStepUp } from '../lib/remoteRuntime'
import { StepUpDialog } from './StepUpDialog'

const mocks = vi.hoisted(() => ({
  client: { device: '', waiting: [], stepUp: null } as RemoteClient,
  watchers: new Set<() => void>(),
}))

vi.mock('../lib/remoteRuntime', () => ({
  getRemoteClient: () => mocks.client,
  subscribeRemoteClient: (w: () => void) => {
    mocks.watchers.add(w)
    return () => mocks.watchers.delete(w)
  },
  submitStepUp: vi.fn(),
  cancelStepUp: vi.fn(),
}))

afterEach(cleanup)

beforeEach(() => {
  mocks.client = {
    device: 'Pixel',
    waiting: ['SaveServerConfig'],
    stepUp: { method: 'SaveServerConfig' },
  }
  mocks.watchers.clear()
  vi.mocked(submitStepUp).mockReset()
  vi.mocked(cancelStepUp).mockReset()
})

const fill = (password: string, code: string) => {
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Authenticator code'), { target: { value: code } })
}

const submit = () =>
  act(async () => {
    fireEvent.submit(screen.getByLabelText('Password').closest('form') as HTMLElement)
  })

describe('StepUpDialog', () => {
  it('renders nothing without a request', () => {
    mocks.client = { device: 'Pixel', waiting: [], stepUp: null }
    const { container } = render(<StepUpDialog />)
    expect(container.firstChild).toBeNull()
  })

  it('names the action and focuses the password', async () => {
    render(<StepUpDialog />)
    expect(screen.getByRole('dialog', { name: 'Save server config' })).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Password')))
  })

  it('submits the password and code and shows the approval', async () => {
    vi.mocked(submitStepUp).mockResolvedValue({ status: 'approved' })
    render(<StepUpDialog />)
    fill('hunter2', '123456')
    await submit()
    expect(submitStepUp).toHaveBeenCalledWith('hunter2', '123456')
    expect(screen.getByText('Approved.')).toBeTruthy()
  })

  it('shows a refusal, clears the code and stays open', async () => {
    vi.mocked(submitStepUp).mockResolvedValue({
      status: 'retry',
      message: 'Wrong password or code.',
    })
    render(<StepUpDialog />)
    fill('hunter2', '123456')
    await submit()
    expect(screen.getByRole('alert').textContent).toBe('Wrong password or code.')
    expect((screen.getByLabelText('Authenticator code') as HTMLInputElement).value).toBe('')
  })

  it('keeps the text of an ended step-up until closed', async () => {
    vi.mocked(submitStepUp).mockResolvedValue({
      status: 'closed',
      message: 'Authenticator approval is off.',
    })
    render(<StepUpDialog />)
    fill('hunter2', '123456')
    await submit()
    expect(screen.getByRole('alert').textContent).toBe('Authenticator approval is off.')
    expect(screen.queryByLabelText('Password')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    // It fades out first.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(cancelStepUp).not.toHaveBeenCalled()
  })

  it('cancels from the button and from Escape', () => {
    render(<StepUpDialog />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(cancelStepUp).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(cancelStepUp).toHaveBeenCalledTimes(2)
  })
})
