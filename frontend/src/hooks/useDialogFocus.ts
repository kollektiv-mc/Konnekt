import { useEffect } from 'react'
import type { RefObject } from 'react'

/**
 * Focuses the first `selector` match under `root` once the dialog is live.
 * Dialog draws its first frame inert, and an inert element takes no focus, so
 * this waits two frames: its fade-in flips that off in the first. `key` runs
 * it again when the dialog's content is replaced in place.
 */
export function useDialogFocus(root: RefObject<HTMLElement | null>, selector: string, key: string) {
  useEffect(() => {
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() =>
        root.current?.querySelector<HTMLElement>(selector)?.focus(),
      )
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [root, selector, key])
}
