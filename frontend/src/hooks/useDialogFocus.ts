import { useEffect } from 'react'
import type { RefObject } from 'react'
import { PHONE_QUERY } from './useIsPhone'

/**
 * Focuses the first `selector` match under `root` once the dialog is live.
 * Dialog draws its first frame inert, and an inert element takes no focus, so
 * this waits two frames: its fade-in flips that off in the first. `key` runs
 * it again when the dialog's content is replaced in place.
 *
 * On a phone a text field is left for a tap and the dialog itself takes focus:
 * a focused field opens the keyboard over the sheet while it slides in, and
 * iOS scrolls the page to reach it.
 */
export function useDialogFocus(root: RefObject<HTMLElement | null>, selector: string, key: string) {
  useEffect(() => {
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        const el = root.current?.querySelector<HTMLElement>(selector)
        const typed = el?.matches('input, textarea') && window.matchMedia?.(PHONE_QUERY).matches
        const target = typed ? el?.closest<HTMLElement>('[role="dialog"]') : el
        target?.focus({ preventScroll: true })
      })
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [root, selector, key])
}
