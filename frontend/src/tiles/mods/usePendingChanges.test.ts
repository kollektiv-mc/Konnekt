import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, renderHook } from '@testing-library/react'
import { models } from '../../../wailsjs/go/models'
import { usePendingChanges } from './usePendingChanges'

afterEach(cleanup)

const mod = (fileName: string) => models.InstalledMod.createFrom({ fileName, enabled: true })

describe('usePendingChanges', () => {
  it('settles while the server is stopped', () => {
    let renders = 0
    const installed = [mod('a.jar')]
    renderHook(() => {
      renders++
      return usePendingChanges(installed, false)
    })
    expect(renders).toBeLessThan(5)
  })

  it('lists what changed since the server started', () => {
    const { result, rerender } = renderHook(
      ({ installed, running }) => usePendingChanges(installed, running),
      { initialProps: { installed: [mod('a.jar')], running: false } },
    )
    const both = [mod('a.jar'), mod('b.jar')]
    rerender({ installed: both, running: false })
    expect(result.current.pending).toHaveLength(0)

    rerender({ installed: both, running: true })
    rerender({ installed: [...both, mod('c.jar')], running: true })
    expect(result.current.pending).toHaveLength(1)
  })
})
