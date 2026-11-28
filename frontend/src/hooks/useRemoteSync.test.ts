import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook } from '@testing-library/react'
import { EventsOn } from '../../wailsjs/runtime/runtime'
import { useRemoteStore } from '../stores/useRemoteStore'
import { EVENTS } from '../lib/constants'
import { isRemoteBrowser } from '../lib/ipc'
import { emitRequestNotification } from '../lib/notify'
import { useRemoteSync } from './useRemoteSync'

vi.mock('../../wailsjs/runtime/runtime', () => ({ EventsOn: vi.fn() }))
vi.mock('../lib/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/ipc')>()),
  isRemoteBrowser: vi.fn(() => false),
}))

vi.mock('../lib/notify', () => ({ emitRequestNotification: vi.fn() }))

const refresh = vi.fn(() => Promise.resolve())

describe('useRemoteSync', () => {
  const off = vi.fn()
  const handlers = new Map<string, (payload?: unknown) => void>()
  const fire = (payload?: unknown, name: string = EVENTS.REMOTE_CHANGED) =>
    handlers.get(name)?.(payload)

  beforeEach(() => {
    vi.clearAllMocks()
    handlers.clear()
    vi.mocked(isRemoteBrowser).mockReturnValue(false)
    vi.mocked(EventsOn).mockImplementation((name, cb) => {
      handlers.set(name, cb as (payload?: unknown) => void)
      return off
    })
    useRemoteStore.setState({ refresh })
  })

  it('reads the state once and subscribes to remote:changed on mount', () => {
    renderHook(() => useRemoteSync())
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(EventsOn).toHaveBeenCalledWith(EVENTS.REMOTE_CHANGED, expect.any(Function))
  })

  it('reads again when remote:changed arrives', () => {
    renderHook(() => useRemoteSync())
    fire()
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => useRemoteSync())
    expect(off).not.toHaveBeenCalled()
    unmount()
    expect(off).toHaveBeenCalledTimes(2)
  })

  describe('remote:stepup', () => {
    const stepUp = (payload: unknown) => fire(payload, EVENTS.REMOTE_STEPUP)

    it('names the device and the action in plain words', () => {
      renderHook(() => useRemoteSync())
      stepUp({ device: 'Pixel', method: 'SaveServerConfig', outcome: 'approved' })
      expect(emitRequestNotification).toHaveBeenCalledWith(
        'info',
        'Pixel used the authenticator to save server config.',
      )
    })

    it('warns when approval by code switched itself off', () => {
      renderHook(() => useRemoteSync())
      stepUp({ device: 'Pixel', method: 'SaveServerConfig', outcome: 'locked' })
      expect(emitRequestNotification).toHaveBeenCalledWith('warn', expect.stringContaining('off'))
    })

    it('reads the state again, and ignores a payload it cannot narrow', () => {
      renderHook(() => useRemoteSync())
      stepUp('nonsense')
      expect(emitRequestNotification).not.toHaveBeenCalled()
      expect(refresh).toHaveBeenCalledTimes(2)
    })
  })

  it('does nothing in a browser served by the listener', () => {
    vi.mocked(isRemoteBrowser).mockReturnValue(true)
    renderHook(() => useRemoteSync())
    expect(refresh).not.toHaveBeenCalled()
    expect(EventsOn).not.toHaveBeenCalled()
  })
})
