import { useEffect, useState } from 'react'
import { DURATION_MS } from '../styles/tokens'

/** How long a page takes to fade over the dashboard, and back: `duration-fast`. */
export const PAGE_MS = DURATION_MS.fast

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
    }, PAGE_MS)
    return () => clearTimeout(timer)
  }, [open])

  return { mounted, shown: shown && open }
}
