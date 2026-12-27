import type { GridItem } from './grid'

/**
 * Every built-in layout a release shipped on the six-column grid, one tile per
 * entry as `id x y w h`, sorted by id. This list is closed: no release after
 * v0.2.0-alpha.3 writes a six-column layout.
 */
const SHIPPED = new Set([
  // v0.1.0-alpha.1 Default
  'backups 3 16 3 6, console 0 0 3 13, notifications 0 13 3 3, performance 3 6 3 6, players 4 0 2 6, quick-commands 3 0 1 6, scheduler 4 12 2 4, server-config 0 22 6 5, stats 3 12 1 4, worlds 0 16 3 6',
  // v0.1.0-alpha.1 Console Focus
  'backups 0 25 3 6, console 0 0 5 15, notifications 0 15 2 2, performance 2 15 2 2, players 4 15 2 2, quick-commands 5 0 1 11, scheduler 3 17 3 8, server-config 0 17 3 8, stats 5 11 1 4, worlds 3 25 3 6',
  // v0.1.0-alpha.1 Compact
  'backups 3 16 3 3, console 0 0 3 10, notifications 3 8 3 2, performance 3 4 3 4, players 4 0 2 4, quick-commands 0 10 3 4, scheduler 3 13 3 3, server-config 0 14 3 5, stats 3 0 1 4, worlds 3 10 3 3',
  // v0.1.0-alpha.1 Essentials
  'console 0 0 3 16, notifications 3 12 3 4, performance 3 4 3 4, players 3 8 3 4, quick-commands 3 0 2 4, stats 5 0 1 4',
  // v0.2.0-alpha.1 Default
  'backups 0 20 3 7, console 0 0 3 16, mods 0 27 3 13, notifications 0 16 3 4, performance 3 11 3 5, players 3 16 3 8, quick-commands 3 0 3 6, scheduler 3 24 3 5, server-config 3 33 3 8, stats 3 6 3 5, worlds 3 29 3 4',
  // v0.2.0-alpha.1 Console Focus
  'backups 0 32 3 8, console 0 0 3 8, mods 0 40 3 8, notifications 3 8 3 8, performance 0 16 3 8, players 3 16 3 8, quick-commands 3 0 3 8, scheduler 0 24 3 8, server-config 3 32 3 8, stats 0 8 3 8, worlds 3 24 3 8',
  // v0.2.0-alpha.1 Compact
  'backups 2 8 2 4, console 0 0 2 4, mods 2 12 2 4, notifications 0 12 2 4, performance 2 4 2 4, players 4 0 2 4, quick-commands 0 4 2 4, scheduler 4 4 2 4, server-config 4 8 2 4, stats 2 0 2 4, worlds 0 8 2 4',
  // v0.2.0-alpha.1 Essentials
  'console 0 0 3 8, notifications 3 16 3 8, performance 3 8 3 8, players 0 16 3 8, quick-commands 3 0 3 8, stats 0 8 3 8',
  // v0.2.0-alpha.3 Console Focus
  'console 0 0 4 16, players 4 10 2 6, quick-commands 4 4 2 6, stats 4 0 2 4',
  // v0.2.0-alpha.3 Compact
  'backups 4 8 2 5, console 0 0 2 10, mods 4 13 2 5, notifications 0 10 2 4, performance 2 9 2 5, players 2 14 2 4, quick-commands 2 0 2 5, scheduler 4 4 2 4, server-config 0 14 2 4, stats 2 5 2 4, worlds 4 0 2 4',
  // v0.2.0-alpha.3 Essentials
  'console 0 6 4 12, notifications 4 12 2 6, performance 2 0 2 6, players 4 0 2 6, quick-commands 4 6 2 6, stats 0 0 2 6',
])

/**
 * True for a stored six-column layout that no release shipped. Found under a
 * built-in name it is the user's own: saving without a new name wrote it there.
 */
export function isOwnLegacyLayout(raw: string): boolean {
  if (!raw.trimStart().startsWith('[')) return false
  try {
    const items = JSON.parse(raw) as GridItem[]
    const key = items
      .map(({ i, x, y, w, h }) => [i, x, y, w, h].join(' '))
      .sort()
      .join(', ')
    return items.length > 0 && !SHIPPED.has(key)
  } catch {
    return false
  }
}
