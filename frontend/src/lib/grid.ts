/**
 * The dashboard grid: twelve columns by twelve rows that always fill the
 * window, so the dashboard never scrolls (docs/design/app/README.md). Tiles
 * rest where they are put; nothing compacts. Every function here is pure, and
 * `components/Dashboard.tsx` is the only place that turns pointers into calls.
 */

export const GRID_COLS = 12
export const GRID_ROWS = 12
/** Space between panels and at the window edge, in px. */
export const GRID_GAP = 6
export const TILE_MIN = { w: 2, h: 2 } as const
/** What a tile dropped into open space asks for; it takes less if less is free. */
export const TILE_SIZE = { w: 3, h: 4 } as const

export interface GridItem {
  i: string
  x: number
  y: number
  w: number
  h: number
}

type Rect = Omit<GridItem, 'i'>

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function inBounds(r: Rect): boolean {
  return r.x >= 0 && r.y >= 0 && r.x + r.w <= GRID_COLS && r.y + r.h <= GRID_ROWS
}

function bigEnough(r: Rect): boolean {
  return r.w >= TILE_MIN.w && r.h >= TILE_MIN.h
}

/** True when every item is inside the grid, at least the minimum size, and none overlap. */
export function isValidLayout(items: readonly GridItem[]): boolean {
  return items.every(
    (a, n) => inBounds(a) && bigEnough(a) && items.every((b, m) => m <= n || !overlaps(a, b)),
  )
}

function clampInto(r: Rect): Rect {
  const w = Math.min(Math.max(r.w, TILE_MIN.w), GRID_COLS)
  const h = Math.min(Math.max(r.h, TILE_MIN.h), GRID_ROWS)
  return {
    w,
    h,
    x: Math.min(Math.max(r.x, 0), GRID_COLS - w),
    y: Math.min(Math.max(r.y, 0), GRID_ROWS - h),
  }
}

/**
 * Move `id` so its top-left cell is (x, y). Into open space it simply moves.
 * Onto another tile the two trade places, each taking the other's rectangle:
 * a full dashboard has no open space, so a trade is the only move it has.
 * Returns null when neither is possible.
 */
export function moveItem(
  items: readonly GridItem[],
  id: string,
  x: number,
  y: number,
  over?: string,
): GridItem[] | null {
  const self = items.find((l) => l.i === id)
  if (!self) return null
  const moved = { ...self, ...clampInto({ ...self, x, y }) }
  const rest = items.filter((l) => l.i !== id)
  // In place, so the tiles keep their order and none is re-inserted mid-glide.
  if (rest.every((l) => !overlaps(l, moved))) return items.map((l) => (l.i === id ? moved : l))
  const other = over && over !== id ? rest.find((l) => l.i === over) : undefined
  if (!other) return null
  return items.map((l) =>
    l.i === id ? { ...other, i: id } : l.i === other.i ? { ...self, i: other.i } : l,
  )
}

/**
 * Resize `id` from its bottom-right corner to w by h. Growing into a
 * neighbour trims that neighbour from the side being pushed, the way a
 * splitter would, as long as it stays at least the minimum size. Returns null
 * when a neighbour cannot give way.
 */
export function resizeItem(
  items: readonly GridItem[],
  id: string,
  w: number,
  h: number,
): GridItem[] | null {
  const self = items.find((l) => l.i === id)
  if (!self) return null
  const next: GridItem = {
    ...self,
    w: Math.min(Math.max(w, TILE_MIN.w), GRID_COLS - self.x),
    h: Math.min(Math.max(h, TILE_MIN.h), GRID_ROWS - self.y),
  }
  const out: GridItem[] = []
  for (const l of items) {
    if (l.i === id) {
      out.push(next)
      continue
    }
    if (!overlaps(l, next)) {
      out.push(l)
      continue
    }
    const right = l.x >= self.x + self.w
    const below = l.y >= self.y + self.h
    const trimmed = right
      ? { ...l, x: next.x + next.w, w: l.x + l.w - (next.x + next.w) }
      : below
        ? { ...l, y: next.y + next.h, h: l.y + l.h - (next.y + next.h) }
        : null
    if (!trimmed || !bigEnough(trimmed)) return null
    out.push(trimmed)
  }
  return isValidLayout(out) ? out : null
}

/** The largest open rectangle that contains the cell (cx, cy), or null if the cell is taken. */
function freeRectAt(items: readonly GridItem[], cx: number, cy: number): Rect | null {
  const free = (r: Rect) => inBounds(r) && items.every((l) => !overlaps(l, r))
  if (!free({ x: cx, y: cy, w: 1, h: 1 })) return null
  let best: Rect = { x: cx, y: cy, w: 1, h: 1 }
  // Twelve by twelve: trying every rectangle that covers the cell is cheap.
  for (let x0 = 0; x0 <= cx; x0++) {
    for (let x1 = cx; x1 < GRID_COLS; x1++) {
      for (let y0 = 0; y0 <= cy; y0++) {
        for (let y1 = cy; y1 < GRID_ROWS; y1++) {
          const r = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
          if (r.w * r.h > best.w * best.h && free(r)) best = r
        }
      }
    }
  }
  return best
}

/**
 * Where a new tile lands when it is dropped on the cell (cx, cy).
 *
 * In open space it takes the default size, or what is free around the cell if
 * that is less. On a tile it halves that tile along its longer side and takes
 * the half the pointer is in. Returns null when the spot can hold neither.
 */
export function placeItem(
  items: readonly GridItem[],
  id: string,
  cx: number,
  cy: number,
): GridItem[] | null {
  if (items.some((l) => l.i === id)) return null
  const open = freeRectAt(items, cx, cy)
  if (open && bigEnough(open)) {
    const w = Math.min(open.w, TILE_SIZE.w)
    const h = Math.min(open.h, TILE_SIZE.h)
    const x = Math.min(Math.max(cx - Math.floor(w / 2), open.x), open.x + open.w - w)
    const y = Math.min(Math.max(cy - Math.floor(h / 2), open.y), open.y + open.h - h)
    return [...items, { i: id, x, y, w, h }]
  }
  const host = itemAt(items, cx, cy)
  if (!host) return null
  const wide = host.w >= host.h
  const size = wide ? host.w : host.h
  if (size < (wide ? TILE_MIN.w : TILE_MIN.h) * 2) return null
  const keep = Math.ceil(size / 2)
  const give = size - keep
  const first = wide ? cx < host.x + host.w / 2 : cy < host.y + host.h / 2
  const [hostAt, newAt] = first ? [give, 0] : [0, keep]
  const kept: GridItem = wide
    ? { ...host, x: host.x + hostAt, w: keep }
    : { ...host, y: host.y + hostAt, h: keep }
  const added: GridItem = wide
    ? { i: id, x: host.x + newAt, y: host.y, w: give, h: host.h }
    : { i: id, x: host.x, y: host.y + newAt, w: host.w, h: give }
  return items.map((l) => (l.i === host.i ? kept : l)).concat(added)
}

/** The tile that covers the cell (cx, cy). */
export function itemAt(items: readonly GridItem[], cx: number, cy: number): GridItem | undefined {
  return items.find((l) => overlaps(l, { x: cx, y: cy, w: 1, h: 1 }))
}

/** True when both layouts put the same tiles in the same places, in any order. */
export function sameLayout(a: readonly GridItem[], b: readonly GridItem[]): boolean {
  return (
    a.length === b.length &&
    a.every((l) => {
      const o = b.find((m) => m.i === l.i)
      return !!o && o.x === l.x && o.y === l.y && o.w === l.w && o.h === l.h
    })
  )
}

/** The grid cell under a point, given the grid element's box. */
export function cellAt(
  box: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  if (
    clientX < box.left ||
    clientY < box.top ||
    clientX >= box.left + box.width ||
    clientY >= box.top + box.height
  ) {
    return null
  }
  return {
    x: Math.min(GRID_COLS - 1, Math.floor(((clientX - box.left) / box.width) * GRID_COLS)),
    y: Math.min(GRID_ROWS - 1, Math.floor(((clientY - box.top) / box.height) * GRID_ROWS)),
  }
}

// ── Stored form ─────────────────────────────────────────────────────────────

const LEGACY_COLS = 6

function isItem(v: unknown): v is GridItem {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return (
    typeof o.i === 'string' &&
    [o.x, o.y, o.w, o.h].every((n) => typeof n === 'number' && Number.isFinite(n))
  )
}

/**
 * A layout saved by the scrolling six-column grid, fitted to this one: columns
 * double, and rows are scaled so the lowest tile ends on the last row. A tile
 * that scaling would crush gets the minimum height and pushes the ones beneath
 * it down, as far as those can still give way. Returns null when more tiles sit
 * above one another than the rows can hold, or when the items overlap.
 */
export function fromLegacy(items: readonly GridItem[]): GridItem[] | null {
  const bottom = Math.max(0, ...items.map((l) => l.y + l.h))
  if (bottom === 0) return []
  const row = (y: number) => Math.round((y * GRID_ROWS) / bottom)
  const isAbove = (a: GridItem, b: GridItem) =>
    a.y < b.y && a.y + a.h <= b.y && a.x < b.x + b.w && a.x + a.w > b.x
  const topDown = [...items].sort((a, b) => a.y - b.y)

  // The last row each tile may end on and leave the tiles beneath it their minimum.
  const limit = new Map<GridItem, number>()
  for (const l of [...topDown].reverse()) {
    const beneath = topDown.filter((m) => isAbove(l, m))
    limit.set(l, Math.min(GRID_ROWS, ...beneath.map((m) => limit.get(m)! - TILE_MIN.h)))
  }

  const fitted = new Map<GridItem, GridItem>()
  for (const l of topDown) {
    const end = limit.get(l)!
    const above = topDown.filter((m) => isAbove(m, l)).map((m) => fitted.get(m)!)
    const y = Math.max(Math.min(row(l.y), end - TILE_MIN.h), ...above.map((m) => m.y + m.h))
    const to = Math.max(Math.min(row(l.y + l.h), end), y + TILE_MIN.h)
    fitted.set(l, {
      i: l.i,
      x: l.x * (GRID_COLS / LEGACY_COLS),
      y,
      w: l.w * (GRID_COLS / LEGACY_COLS),
      h: to - y,
    })
  }
  const converted = items.map((l) => fitted.get(l)!)
  return isValidLayout(converted) ? converted : null
}

/**
 * Read a stored layout. The current form is `{ grid: 12, items }`; a bare
 * array is the six-column form and is converted. Returns null for anything
 * that cannot be shown, so the caller falls back to a built-in layout.
 */
export function parseLayout(raw: string): GridItem[] | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (Array.isArray(data)) {
    const items = data.filter(isItem).map(({ i, x, y, w, h }) => ({ i, x, y, w, h }))
    return fromLegacy(items)
  }
  if (typeof data !== 'object' || data === null) return null
  const { grid, items } = data as { grid?: unknown; items?: unknown }
  if (grid !== GRID_COLS || !Array.isArray(items)) return null
  const clean = items.filter(isItem).map(({ i, x, y, w, h }) => ({ i, x, y, w, h }))
  return isValidLayout(clean) ? clean : null
}

export function serializeLayout(items: readonly GridItem[]): string {
  return JSON.stringify({
    grid: GRID_COLS,
    items: items.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })),
  })
}
