import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'
import type { GridItem } from '../lib/grid'
import { readTranslation, tileMotion, type Box } from '../lib/gridMotion'
import { DURATION_MS } from '../styles/tokens'

// `ease-standard`, spelled out: the Web Animations API takes no token.
const TIMING = { duration: DURATION_MS.panel, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' } as const

export interface Drag {
  id: string
  clientX: number
  clientY: number
  /** Where on the tile it was grabbed, as a fraction of its width and height. */
  grabX: number
  grabY: number
}

interface Playing {
  move?: Animation
  block?: Animation
  face?: Animation
  /** The element `block` plays on: a slot that becomes a tile gets a new one. */
  sized?: HTMLElement
}

const slotOf = (el: HTMLElement): Box => ({
  x: el.offsetLeft,
  y: el.offsetTop,
  w: el.offsetWidth,
  h: el.offsetHeight,
})

const items = (root: HTMLElement) =>
  Array.from(root.querySelectorAll<HTMLElement>(':scope > [data-grid-item]'))

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * Motion for the dashboard grid while it is being arranged.
 *
 * Tiles are placed by CSS grid lines, which cannot be transitioned. So after
 * every change of the layout this compares where each grid item was drawn
 * with the slot it has now, and plays the difference. It knows nothing about
 * moves, trades, resizes or drops: whatever changes the layout, every item it
 * touches glides to its place, and one caught mid-glide starts from where it
 * is. An item new to the grid fades in.
 *
 * The tile being dragged is carried under the pointer by `dragTo`, on top of
 * its slot, and settles into the slot when it is let go.
 *
 * An item on its way carries `data-gliding`.
 *
 * `active` is false outside arranging, where a layout switch must place the
 * tiles at once. The change that ends arranging still plays.
 */
export function useGridMotion(
  grid: RefObject<HTMLElement | null>,
  layout: readonly GridItem[],
  active: boolean,
  draggedId: string | null,
) {
  const slots = useRef(new Map<string, Box>())
  const playing = useRef(new Map<string, Playing>())
  const wasActive = useRef(active)
  const drawn = useRef(false)
  const drag = useRef<Drag | null>(null)
  // How far the dragged tile is carried from its slot, kept so it need not be read back from its style.
  const carried = useRef<{ id: string; x: number; y: number } | null>(null)

  const carry = useCallback((el: HTMLElement, d: Drag) => {
    const origin = el.offsetParent?.getBoundingClientRect()
    if (!origin) return
    const x = d.clientX - d.grabX * el.offsetWidth - origin.left - el.offsetLeft
    const y = d.clientY - d.grabY * el.offsetHeight - origin.top - el.offsetTop
    el.style.translate = `${x}px ${y}px`
    carried.current = { id: d.id, x, y }
  }, [])

  /** Keeps the dragged tile under the pointer. Called from the pointer handler, outside React's render. */
  const dragTo = useCallback(
    (d: Drag) => {
      drag.current = d
      const el = grid.current?.querySelector<HTMLElement>(`:scope > [data-grid-item="${d.id}"]`)
      if (el) carry(el, d)
    },
    [grid, carry],
  )

  useLayoutEffect(() => {
    const root = grid.current
    if (!root) return
    // The first run only records the slots: nothing was drawn before it.
    const animate = drawn.current && (active || wasActive.current) && !still()
    drawn.current = true
    wasActive.current = active
    const next = new Map<string, Box>()
    for (const el of items(root)) {
      const id = el.dataset.gridItem ?? ''
      const slot = slotOf(el)
      next.set(id, slot)
      if (typeof el.animate !== 'function') continue
      const before = slots.current.get(id)
      const block = el.querySelector<HTMLElement>('[data-tile-block]')
      const face = el.querySelector<HTMLElement>('[data-tile-face]')

      // Where it is drawn now: its old slot, moved by a glide still playing
      // and by the drag, at the size its block has reached.
      const was = playing.current.get(id)
      const glide = readTranslation(getComputedStyle(el).transform)
      const held = carried.current?.id === id ? carried.current : { x: 0, y: 0 }
      const sizing = block && was?.sized === block && was.block?.playState === 'running'
      const from: Box | null = before
        ? {
            x: before.x + glide.x + held.x,
            y: before.y + glide.y + held.y,
            w: sizing ? block.offsetWidth : before.w,
            h: sizing ? block.offsetHeight : before.h,
          }
        : null
      was?.move?.cancel()
      was?.block?.cancel()
      was?.face?.cancel()
      playing.current.delete(id)
      delete el.dataset.gliding

      const dragged = draggedId === id && drag.current?.id === id ? drag.current : null
      if (dragged) carry(el, dragged)
      else if (carried.current?.id === id) {
        el.style.translate = ''
        carried.current = null
      }
      if (!animate) continue
      if (!from) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], TIMING)
        continue
      }

      const lead = dragged && carried.current ? carried.current : { x: 0, y: 0 }
      const motion = tileMotion(from, { ...slot, x: slot.x + lead.x, y: slot.y + lead.y })
      const now: Playing = {
        move: motion.move ? el.animate(motion.move, TIMING) : undefined,
        block: motion.block && block ? block.animate(motion.block, TIMING) : undefined,
        face: motion.face && face ? face.animate(motion.face, TIMING) : undefined,
        sized: block ?? undefined,
      }
      const last = now.move ?? now.block
      if (!last) continue
      playing.current.set(id, now)
      // Marked while it is on its way, so the dashboard can draw it opaque
      // and over the tiles it passes. A glide that is cut short is cancelled
      // above, which rejects `finished`.
      el.dataset.gliding = ''
      last.finished.then(
        () => {
          if (playing.current.get(id) === now) delete el.dataset.gliding
        },
        () => {},
      )
    }
    slots.current = next
    if (!draggedId) drag.current = null
  }, [grid, layout, active, draggedId, carry])

  // A window resize moves every slot. The next change must start from the
  // new ones, or every tile would glide from where the old window had it.
  useLayoutEffect(() => {
    const root = grid.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      for (const el of items(root)) slots.current.set(el.dataset.gridItem ?? '', slotOf(el))
    })
    observer.observe(root)
    return () => observer.disconnect()
  }, [grid])

  return dragTo
}
