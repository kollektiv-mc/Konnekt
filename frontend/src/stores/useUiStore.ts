import { create } from 'zustand'
import type { SettingsSection } from '../components/SettingsModal'

type CloseGuard = (proceed: () => void) => boolean

// What the store actually holds for a guard: a forwarder to a slot that
// setCloseGuard empties when the guard is replaced or cleared. Built here, at
// module level, so the forwarder closes over the slot and nothing else.
//
// Holding the tile's own function kept that tile alive after it closed (#767).
// A guard written inline in a component shares V8's context for that render
// with every other closure there, and those reach the component's state, so
// the config editor's guard reached the whole open file. A component that
// subscribes to this entire store keeps the snapshot it
// last rendered, guard included, until it next re-renders, which can be never.
// With the slot emptied, a stale snapshot holds an empty forwarder.
function forwardingGuard(slot: { fn: CloseGuard | null }): CloseGuard {
  return (proceed) => slot.fn?.(proceed) ?? false
}

let liveGuard: { fn: CloseGuard | null } | null = null

interface UiStore {
  // Request to open a tile as a page, raised by the menu or a toast; consumed + cleared by Dashboard.
  maximizeRequest: { id: string; rect: DOMRect | null } | null
  requestMaximize: (id: string, rect: DOMRect | null) => void
  clearMaximizeRequest: () => void
  // The tile Dashboard has maximized, mirrored here so App and the top bar can
  // read it.
  maximizedTileId: string | null
  setMaximizedTileId: (id: string | null) => void
  // A page opened from inside a tile's page (the scheduler's graph editor).
  // The top bar reads "Close {label}", and that button and Escape call `close`
  // rather than closing the tile. Cleared by whoever set it when it unmounts.
  innerPage: { label: string; close: () => void } | null
  setInnerPage: (page: { label: string; close: () => void } | null) => void
  // Bumped to ask Dashboard to close any open fullscreen (e.g. utility-tile click).
  closeRequest: number
  requestCloseMaximize: () => void
  // The tool being dragged out of the menu, so Dashboard shows where it will land.
  draggingTileId: string | null
  setDraggingTileId: (id: string | null) => void
  // Set by the maximized tile to veto whatever would discard it: a close, or a
  // server switch (lib/switchServer.ts). `proceed` is the vetoed action itself.
  // Returning false lets it run; returning true means the guard has taken over,
  // shows its own confirm UI, and calls `proceed` if and when the user agrees
  // (or never, on cancel). A guard that only wants to swallow the request, like
  // the command library closing its own dialog, may ignore `proceed`.
  closeGuard: CloseGuard | null
  setCloseGuard: (fn: CloseGuard | null) => void
  // Clears `fn` if it is still the guard. A page that leaves after the next
  // one has set its own guard must not take that one with it.
  clearCloseGuard: (fn: CloseGuard) => void

  // The server manager, and the disconnect confirm.
  //
  // Held here rather than in the top bar that opens them because both render at
  // app level. Which one ends up on top is the layering scale's call
  // (lib/layers.ts); it used to be document order, which is how the manager
  // opened under a maximized tile.
  serverManagerOpen: boolean
  /** A config id, or the add-server sentinel. */
  serverManagerSelection: string
  openServerManager: (selection: string) => void
  closeServerManager: () => void
  /** Id of the server whose disconnect is awaiting confirmation. */
  pendingDisconnect: string | null
  setPendingDisconnect: (id: string | null) => void

  /** The menu drawer over the tiles (components/MenuDrawer.tsx). */
  drawerOpen: boolean
  setDrawerOpen: (open: boolean) => void
  /** Layout editing: tiles show their grip, remove and resize marks. */
  layoutEditing: boolean
  setLayoutEditing: (editing: boolean) => void
  /** Settings is a page, not a dialog; the section is where it opens. */
  settingsOpen: boolean
  settingsSection: SettingsSection | undefined
  openSettings: (section?: SettingsSection) => void
  closeSettings: () => void
}

export const useUiStore = create<UiStore>((set) => ({
  maximizeRequest: null,
  requestMaximize: (id, rect) => set({ maximizeRequest: { id, rect } }),
  clearMaximizeRequest: () => set({ maximizeRequest: null }),

  maximizedTileId: null,
  setMaximizedTileId: (id) => set({ maximizedTileId: id }),
  innerPage: null,
  setInnerPage: (page) => set({ innerPage: page }),

  closeRequest: 0,
  requestCloseMaximize: () => set((s) => ({ closeRequest: s.closeRequest + 1 })),

  draggingTileId: null,
  setDraggingTileId: (id) => set({ draggingTileId: id }),

  closeGuard: null,
  setCloseGuard: (fn) => {
    if (liveGuard) liveGuard.fn = null
    liveGuard = fn ? { fn } : null
    set({ closeGuard: liveGuard ? forwardingGuard(liveGuard) : null })
  },
  clearCloseGuard: (fn) => {
    if (liveGuard?.fn !== fn) return
    liveGuard.fn = null
    liveGuard = null
    set({ closeGuard: null })
  },

  serverManagerOpen: false,
  serverManagerSelection: '',
  openServerManager: (selection) =>
    set({ serverManagerOpen: true, serverManagerSelection: selection }),
  closeServerManager: () => set({ serverManagerOpen: false }),

  pendingDisconnect: null,
  setPendingDisconnect: (id) => set({ pendingDisconnect: id }),

  drawerOpen: false,
  setDrawerOpen: (open) => set({ drawerOpen: open }),
  layoutEditing: false,
  setLayoutEditing: (editing) => set({ layoutEditing: editing }),
  settingsOpen: false,
  settingsSection: undefined,
  openSettings: (section) =>
    set({ settingsOpen: true, settingsSection: section, drawerOpen: false }),
  closeSettings: () => set({ settingsOpen: false }),
}))
