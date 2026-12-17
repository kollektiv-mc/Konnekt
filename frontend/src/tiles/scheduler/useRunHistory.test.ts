import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor, act } from '@testing-library/react'
import * as App from '../../../wailsjs/go/main/App'
import type { models } from '../../../wailsjs/go/models'
import { useRunHistory } from './useRunHistory'

vi.mock('../../../wailsjs/go/main/App')

const record = (id: string) => ({ id }) as models.RunRecord

beforeEach(() => vi.clearAllMocks())

describe('useRunHistory', () => {
  it('loads the history, and again when the signal changes', async () => {
    vi.mocked(App.GetScheduleRunHistory).mockResolvedValueOnce([record('one')])
    const { result, rerender } = renderHook(({ signal }) => useRunHistory('srv', signal), {
      initialProps: { signal: {} },
    })
    await waitFor(() => expect(result.current.runs.map((r) => r.id)).toEqual(['one']))

    vi.mocked(App.GetScheduleRunHistory).mockResolvedValueOnce([record('two'), record('one')])
    rerender({ signal: {} })
    await waitFor(() => expect(result.current.runs.map((r) => r.id)).toEqual(['two', 'one']))
  })

  it('keeps the last list when a read fails', async () => {
    vi.mocked(App.GetScheduleRunHistory).mockResolvedValueOnce([record('one')])
    const { result } = renderHook(() => useRunHistory('srv', null))
    await waitFor(() => expect(result.current.runs).toHaveLength(1))

    vi.mocked(App.GetScheduleRunHistory).mockRejectedValueOnce(new Error('down'))
    act(() => result.current.refresh())
    await waitFor(() => expect(App.GetScheduleRunHistory).toHaveBeenCalledTimes(2))
    expect(result.current.runs).toHaveLength(1)
  })
})
