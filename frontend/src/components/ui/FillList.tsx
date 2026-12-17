import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'

interface FillListProps<T> {
  items: readonly T[]
  /** Height of one row in px. A full list's rows grow a little past it to end on the tile's edge. */
  rowHeight: number
  /** Space between rows in px. */
  gap?: number
  keyOf: (item: T) => string
  children: (item: T, index: number) => ReactNode
  className?: string
  /** Padding that lines "N more" up with the rows' text where they lead with an icon or a time. */
  moreClass?: string
}

/**
 * A list on a dashboard tile. It fills the room it is given and never
 * scrolls: when more items exist than fit, the last row reads "N more"
 * (docs/design/app/README.md, Tile sizes). The count comes from the list's
 * measured height, so a taller tile simply shows more rows.
 */
export function FillList<T>({
  items,
  rowHeight,
  gap = 0,
  keyOf,
  children,
  className = '',
  moreClass = '',
}: FillListProps<T>) {
  const ref = useRef<HTMLDivElement>(null)
  // Null until measured, so no row is drawn and then taken away.
  const [fit, setFit] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () =>
      setFit(Math.max(0, Math.floor((el.clientHeight + gap) / (rowHeight + gap))))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // Flushed so the new size is drawn in the frame that resized the element.
    const observer = new ResizeObserver(() => flushSync(measure))
    observer.observe(el)
    return () => observer.disconnect()
  }, [rowHeight, gap])

  const over = fit !== null && items.length > fit
  const shown = fit === null ? [] : over ? items.slice(0, Math.max(0, fit - 1)) : items
  // A full list shares out the part of a row left under it, so its last row
  // ends on the tile's edge; a list with room to spare keeps its row height.
  const row = over ? { minHeight: rowHeight } : { height: rowHeight }
  const rowClass = `flex min-w-0 items-center ${over ? 'flex-1' : 'shrink-0'}`

  return (
    // 8px wider than its rows' text on both sides: a row's hover or selected
    // band reaches that far (`-mx-2 px-2`), and the clip must not cut it off
    // at the text's edge.
    <div
      ref={ref}
      className={`-mx-2 flex min-h-0 flex-1 flex-col overflow-hidden px-2 ${className}`}
      // eslint-disable-next-line no-restricted-syntax -- the gap is the caller's number, which the row count is computed from
      style={{ gap }}
    >
      {shown.map((item, index) => (
        // eslint-disable-next-line no-restricted-syntax -- the row height is the number the row count is computed from
        <div key={keyOf(item)} className={rowClass} style={row}>
          {children(item, index)}
        </div>
      ))}
      {over && fit > 0 && (
        // eslint-disable-next-line no-restricted-syntax -- as above
        <div className={`text-text-muted ${rowClass} ${moreClass}`} style={row}>
          {items.length - shown.length} more
        </div>
      )}
    </div>
  )
}
