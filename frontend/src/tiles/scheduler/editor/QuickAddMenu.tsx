import { useState, useEffect, useLayoutEffect, useRef, useMemo } from 'react'
import type { RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { models } from '../../../../wailsjs/go/models'
import { Tooltip } from '../../../components/ui/Tooltip'
import { useOutsideDismiss } from '../../../hooks/useOutsideDismiss'
import { Icon } from '../../../components/ui/Icon'
import { TextInput } from '../../../components/ui/TextInput'
import { ChevronRight } from '../../../lib/icons'
import { categoryLabel, NO_GRAPH_KEYS, orderedCategories } from './blockMeta'
import { blockEntries } from './blockGroups'
import { placeFlyoutTop, placeGroupPanelLeft, placeQuickAdd, type Size } from './quickAddPlacement'

// The panels as the Graph-Add board draws them: the category list, then a
// wider list of blocks beside it. First-paint height is a guess; the primary
// panel is measured before the browser paints.
const PRIMARY_W = 208
const FLYOUT_W = 228
const INITIAL_PANEL: Size = { w: PRIMARY_W, h: 0 }
// The panel's inner padding: a fly-out lines its first row up with the row that opened it.
const PAD = 4

// Same 33px row as MenuRow: a 17px line with 8px above and below.
const ROW =
  'text-text-primary flex w-full cursor-pointer items-center justify-between gap-4 px-3 py-2 text-left leading-[17px] select-none'

interface Props {
  blockDefs: models.BlockDef[]
  screenPos: { x: number; y: number }
  onPick: (def: models.BlockDef) => void
  onClose: () => void
  /** The search field shows at once (a right-click, Tab); otherwise the first key typed brings it. */
  search?: boolean
  /** An exit is playing (QuickAddHost keeps the menu mounted for it). */
  leaving?: boolean
  /**
   * The toolbar's add button. A press on it is not a press outside, so its own
   * click can close the list rather than the press closing it and the click
   * opening it again.
   */
  trigger?: RefObject<HTMLElement | null>
}

export function QuickAddMenu({
  blockDefs,
  screenPos,
  onPick,
  onClose,
  search = false,
  leaving = false,
  trigger,
}: Props) {
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [highlightIdx, setHighlightIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const flyoutRef = useRef<HTMLDivElement>(null)
  const groupPanelRef = useRef<HTMLDivElement>(null)
  const [panelSize, setPanelSize] = useState<Size>(INITIAL_PANEL)
  const [flyoutHeight, setFlyoutHeight] = useState(0)
  // The hovered category row's top, from the primary panel's top (#672).
  const [rowOffset, setRowOffset] = useState(0)
  // A group row in the fly-out opens a third panel, placed the same way: level
  // with its row, measured, clamped.
  const [activeGroup, setActiveGroup] = useState<string | null>(null)
  const [groupHeight, setGroupHeight] = useState(0)
  const [groupOffset, setGroupOffset] = useState(0)
  const categories = orderedCategories(blockDefs)

  const showSearch = search || query !== ''
  useEffect(() => {
    if (showSearch) inputRef.current?.focus()
  }, [showSearch])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return blockDefs.filter(
      (d) =>
        d.label.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        (d.group ?? '').toLowerCase().includes(q) ||
        (d.description ?? '').toLowerCase().includes(q),
    )
  }, [blockDefs, query])

  const isSearching = query.trim().length > 0

  useEffect(() => {
    setHighlightIdx(0)
  }, [query])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose()
        return
      }
      // With no field showing yet, the first printable key opens it.
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (document.activeElement !== inputRef.current) setQuery((q) => q + e.key)
        return
      }
      if (!isSearching) return
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setHighlightIdx((i) => Math.min(i + 1, filtered.length - 1))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setHighlightIdx((i) => Math.max(i - 1, 0))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (filtered[highlightIdx]) onPick(filtered[highlightIdx])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, isSearching, filtered, highlightIdx, onPick])

  // Measure the rendered panel so flipping and clamping use its real size, not
  // a constant that drifts from the CSS. Runs before paint, again whenever the
  // row count (and so the height) changes.
  const rowCount = isSearching ? filtered.length : categories.length
  useLayoutEffect(() => {
    const el = panelRef.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    setPanelSize((prev) => (prev.w === width && prev.h === height ? prev : { w: width, h: height }))
  }, [rowCount])

  const viewport = { w: window.innerWidth, h: window.innerHeight }
  const { primaryLeft, primaryTop, flyoutLeft } = placeQuickAdd(
    screenPos,
    panelSize,
    viewport,
    FLYOUT_W,
  )
  const flyoutTop = placeFlyoutTop(primaryTop, rowOffset, flyoutHeight, viewport.h)

  // A press outside closes it, with no backdrop to eat that press: the one
  // that closes the menu also pans, selects or opens the next menu.
  useOutsideDismiss(!leaving, onClose, [panelRef, flyoutRef, groupPanelRef, trigger], true)

  const activeDefs = activeCategory ? blockDefs.filter((d) => d.category === activeCategory) : []
  const activeEntries = blockEntries(activeDefs)
  const activeGroupEntry = activeEntries.find((e) => e.kind === 'group' && e.name === activeGroup)
  const groupDefs = activeGroupEntry?.kind === 'group' ? activeGroupEntry.defs : []
  const showGroupPanel = !isSearching && activeCategory !== null && groupDefs.length > 0
  const groupTop = placeFlyoutTop(flyoutTop, groupOffset, groupHeight, viewport.h)
  const groupLeft = placeGroupPanelLeft(primaryLeft, flyoutLeft, panelSize.w, FLYOUT_W, viewport.w)

  // The fly-out is measured like the primary panel, so the clamp to the window
  // uses its real height. Re-run per category, since each list is a different
  // length.
  useLayoutEffect(() => {
    const el = flyoutRef.current
    if (!el) return
    const { height } = el.getBoundingClientRect()
    setFlyoutHeight((prev) => (prev === height ? prev : height))
  }, [activeCategory, isSearching, activeDefs.length])

  useLayoutEffect(() => {
    const el = groupPanelRef.current
    if (!el) return
    const { height } = el.getBoundingClientRect()
    setGroupHeight((prev) => (prev === height ? prev : height))
  }, [activeGroup, activeCategory, isSearching, groupDefs.length])

  function hoverCategory(cat: string, row: HTMLElement) {
    const panel = panelRef.current
    if (panel)
      setRowOffset(row.getBoundingClientRect().top - panel.getBoundingClientRect().top - PAD)
    // A group belongs to the category it was opened in; a same-named group in
    // the next category must not open by itself.
    if (cat !== activeCategory) setActiveGroup(null)
    setActiveCategory(cat)
  }

  function hoverGroup(name: string, row: HTMLElement) {
    const flyout = flyoutRef.current
    if (flyout)
      setGroupOffset(row.getBoundingClientRect().top - flyout.getBoundingClientRect().top - PAD)
    setActiveGroup(name)
  }

  // A block row in either fly-out panel. Hovering one also closes any open group
  // panel: the pointer has left the group row for a plain block.
  function blockRow(def: models.BlockDef, inFlyout: boolean) {
    return (
      <Tooltip key={def.id} text={def.description}>
        <div
          onClick={() => onPick(def)}
          className={`${ROW} hover:bg-hover`}
          // A member of the group panel itself is where the pointer is headed,
          // so only the fly-out's own blocks close it.
          onMouseEnter={inFlyout ? () => setActiveGroup(null) : undefined}
        >
          {def.label}
        </div>
      </Tooltip>
    )
  }

  // Every panel carries NO_GRAPH_KEYS. The menu is portaled to body, well
  // outside the canvas, but React Flow binds its keys to the document, so being
  // elsewhere in the tree guards nothing (#159).
  const panelClass = (w: string) =>
    `fixed z-popover ${w} bg-overlay shadow-overlay p-1 ${NO_GRAPH_KEYS} ${leaving ? 'menu-out pointer-events-none' : 'menu-in'}`

  // Portaled to body so the menu escapes the maximized tile's stacking
  // context; z-popover carries it over the maximize overlay (lib/layers.ts).
  return createPortal(
    <>
      {/* Primary panel */}
      <div
        ref={panelRef}
        className={panelClass('w-[208px]')}
        // eslint-disable-next-line no-restricted-syntax -- left/top are viewport-computed positions (clamped against window dimensions)
        style={{ left: primaryLeft, top: primaryTop }}
      >
        {showSearch && (
          <TextInput
            ref={inputRef}
            label="Search blocks"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-1 w-full"
          />
        )}

        <div className="max-h-[260px] overflow-y-auto">
          {isSearching ? (
            filtered.length === 0 ? (
              <div className="text-text-muted px-3 py-2">No blocks</div>
            ) : (
              filtered.map((def, i) => (
                <Tooltip key={def.id} text={def.description}>
                  <div
                    onClick={() => onPick(def)}
                    onMouseEnter={() => setHighlightIdx(i)}
                    className={`${ROW} ${i === highlightIdx ? 'bg-hover' : 'bg-transparent'}`}
                  >
                    {def.label}
                  </div>
                </Tooltip>
              ))
            )
          ) : (
            categories.map((cat) => (
              <div
                key={cat}
                onMouseEnter={(e) => hoverCategory(cat, e.currentTarget)}
                className={`${ROW} ${activeCategory === cat ? 'bg-hover' : 'bg-transparent'}`}
              >
                <span>{categoryLabel(cat)}</span>
                <Icon icon={ChevronRight} size="xs" className="text-text-muted" />
              </div>
            ))
          )}
        </div>
      </div>

      {/* Fly-out for category browse — hidden when searching */}
      {!isSearching && activeCategory && (
        <div
          ref={flyoutRef}
          className={panelClass('w-[228px]')}
          // eslint-disable-next-line no-restricted-syntax -- left/top are viewport-computed positions (clamped against window dimensions)
          style={{ left: flyoutLeft, top: flyoutTop }}
        >
          {activeEntries.map((entry) => {
            if (entry.kind === 'block') return blockRow(entry.def, true)
            return (
              <div
                key={`group:${entry.name}`}
                onMouseEnter={(e) => hoverGroup(entry.name, e.currentTarget)}
                className={`${ROW} ${activeGroup === entry.name ? 'bg-hover' : 'bg-transparent'}`}
              >
                <span>{entry.name}</span>
                <Icon icon={ChevronRight} size="xs" className="text-text-muted" />
              </div>
            )
          })}
        </div>
      )}

      {/* A group's blocks, beside the fly-out and level with the group's row */}
      {showGroupPanel && (
        <div
          ref={groupPanelRef}
          className={panelClass('w-[228px]')}
          // eslint-disable-next-line no-restricted-syntax -- left/top are viewport-computed positions (clamped against window dimensions)
          style={{ left: groupLeft, top: groupTop }}
        >
          {groupDefs.map((def) => blockRow(def, false))}
        </div>
      )}
    </>,
    document.body,
  )
}
