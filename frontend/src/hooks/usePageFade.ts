import { useEffect, useState } from 'react'
import { DURATION_MS } from '../styles/tokens'
import { PHONE_QUERY } from './useIsPhone'

/**
 * How long a page takes to come in over the dashboard, and go: it fades in
 * `duration-fast`, and on a phone's width it slides in `duration-panel`, the
 * way a detail page does (PageLayer, Dialog).
 */
export function pageMs(): number {
  return window.matchMedia?.(PHONE_QUERY).matches ? DURATION_MS.panel : DURATION_MS.fast
}

/**
 * Keeps a page mounted while it fades out. `mounted` says whether to render
 * it at all; `shown` is false for the first frame and during the exit, which
 * is what the opacity transition runs between.
 */
export function usePageFade(open: boolean) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  if (open && !mounted) setMounted(true)

  useEffect(() => {
    if (open) {
      const frame = requestAnimationFrame(() => setShown(true))
      return () => cancelAnimationFrame(frame)
    }
    const timer = setTimeout(() => {
      setMounted(false)
      setShown(false)
    }, pageMs())
    return () => clearTimeout(timer)
  }, [open])

  return { mounted, shown: shown && open }
}
