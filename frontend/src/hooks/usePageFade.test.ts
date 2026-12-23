import { afterEach, describe, expect, it, vi } from 'vitest'
import { DURATION_MS } from '../styles/tokens'
import { pageMs } from './usePageFade'

function matches(on: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: on, media: query }))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('pageMs', () => {
  it('is the fade on a wide window', () => {
    matches(false)
    expect(pageMs()).toBe(DURATION_MS.fast)
  })

  // A phone slides its pages in, which takes the panel's longer duration.
  it('is the slide on a phone', () => {
    matches(true)
    expect(pageMs()).toBe(DURATION_MS.panel)
  })
})
