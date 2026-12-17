import { useCallback, useEffect, useState } from 'react'
import type { AnimationEvent } from 'react'

// What ends an exit: the one `menu-out` keyframe (scheduler.css). The fallback
// is used where the token cannot be read (jsdom loads no stylesheet), and is
// kept in step with the token.
const OUT = 'menu-out'
const TOKEN = '--duration-fast'
const FALLBACK_MS = 150
// Past the animation's own end, so animationend wins whenever it fires.
const SLACK_MS = 60

function reducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

// A CSS time in milliseconds. The built stylesheet is minified, which writes
// the token's 150ms as .15s, so the unit has to be read rather than assumed:
// parsing it as milliseconds cut every exit to the slack alone.
export function cssTimeMs(value: string): number {
  const n = parseFloat(value)
  if (!Number.isFinite(n) || n <= 0) return NaN
  return value.trim().endsWith('ms') ? n : n * 1000
}

function exitMs(): number {
  const ms = cssTimeMs(getComputedStyle(document.documentElement).getPropertyValue(TOKEN))
  return (Number.isFinite(ms) ? ms : FALLBACK_MS) + SLACK_MS
}

/**
 * Keeps a menu or fly-out mounted for as long as its exit animation runs.
 * `open` going false starts the exit: `leaving` is true, the panel gets
 * `menu-out` and ignores the pointer, and it unmounts once that animation ends
 * (or when a timeout of about the same length fires, so a missing
 * `animationend` can never leave it on screen). `open` going true again
 * mid-exit cancels it. With reduced motion there is no animation to wait for,
 * so it goes at once.
 *
 * Put `panelClass` on the panel, `inert` on the outermost element (it is what
 * keeps a focused row from being pressed a second time by the keyboard during
 * the exit), hang `onAnimationEnd` on the panel (or an ancestor of it), and
 * render nothing while `mounted` is false. Escape and close handlers belong to
 * `open`, not `mounted`, so they are already off by the time `leaving` is true.
 *
 * A menu whose panel animates by a transition of its own (`Popover`) takes
 * only `mounted` from it, to keep its rows drawn while that plays; no
 * animation event arrives, so the timeout is what unmounts them.
 */
export function usePresence(open: boolean) {
  const [mounted, setMounted] = useState(open)
  // Derived during render rather than in an effect, so an opening menu is
  // drawn in the frame it is asked for, and a reduced-motion one is gone in it.
  if (open && !mounted) setMounted(true)
  if (!open && mounted && reducedMotion()) setMounted(false)

  const leaving = !open && mounted

  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => setMounted(false), exitMs())
    return () => clearTimeout(timer)
  }, [leaving])

  const onAnimationEnd = useCallback(
    (e: AnimationEvent) => {
      if (leaving && e.animationName === OUT) setMounted(false)
    },
    [leaving],
  )

  return {
    mounted: open || mounted,
    leaving,
    inert: leaving,
    onAnimationEnd,
    panelClass: leaving ? 'menu-out pointer-events-none' : 'menu-in',
  }
}

/**
 * The last non-null `value`, for a surface whose parent clears what it shows the
 * moment it closes: the exit still has to draw the content it had.
 */
export function useRetained<T>(value: T | null): T | null {
  const [kept, setKept] = useState(value)
  if (value !== null && value !== kept) setKept(value)
  return value ?? kept
}
