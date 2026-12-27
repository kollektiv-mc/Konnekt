import { create } from 'zustand'
import type { LayoutPreset } from '../types'
import { ALL_TILE_IDS, DEFAULT_LAYOUT_PRESETS } from '../lib/constants'
import { parseLayout, serializeLayout, type GridItem } from '../lib/grid'
import { isOwnLegacyLayout } from '../lib/legacyLayouts'
import { errMsg, hasWailsBridge } from '../lib/ipc'
import {
  GetLayoutPresets,
  SaveLayoutPreset,
  DeleteLayoutPreset,
  GetActiveLayout,
  SaveActiveLayout,
  SaveActiveTiles,
} from '../../wailsjs/go/main/App'

const KNOWN = new Set<string>(ALL_TILE_IDS)
const BUILT_IN = new Map(DEFAULT_LAYOUT_PRESETS.map((p) => [p.name, p.layout]))

export const isBuiltInLayout = (name: string) => BUILT_IN.has(name)

const known = (items: readonly GridItem[]) => items.filter((l) => KNOWN.has(l.i))
const defaultItems = () => parseLayout(DEFAULT_LAYOUT_PRESETS[0].layout) ?? []

/**
 * A stored preset, readable by this grid. A layout saved by the six-column
 * grid is replaced by the built-in of the same name (`loadPresets` copies it
 * first if the user had changed it), and converted when it has no built-in. One
 * that cannot be read shows as Default and is not `readable`: the file then
 * still holds the only copy of what the user arranged.
 */
function readPreset(p: LayoutPreset): { preset: LayoutPreset; readable: boolean } {
  const current = !p.layout.trimStart().startsWith('[')
  const items = parseLayout(p.layout)
  if (current && items) return { preset: p, readable: true }
  const builtIn = BUILT_IN.get(p.name)
  if (builtIn) return { preset: { name: p.name, layout: builtIn }, readable: true }
  return {
    preset: { name: p.name, layout: serializeLayout(items ?? defaultItems()) },
    readable: items !== null,
  }
}

/** The name a layout of the user's own moves to when the new built-in takes its place. */
function oldName(name: string, taken: readonly LayoutPreset[]): string {
  let next = `${name} (old)`
  for (let n = 2; taken.some((p) => p.name === next); n++) next = `${name} (old ${n})`
  return next
}

interface LayoutStore {
  presets: LayoutPreset[]
  activePresetName: string
  /** The tiles on the dashboard and where. A tile is placed when it is in here. */
  currentLayout: GridItem[]
  error: string | null
  loadPresets: () => Promise<void>
  /** Show a preset on the dashboard. */
  loadPreset: (name: string) => void
  /** Keep the dashboard as it stands under `name`, new or existing. */
  savePreset: (name: string) => Promise<void>
  deletePreset: (name: string) => Promise<void>
  /** Put a built-in back to how it shipped; a custom layout back to how it was saved. */
  resetPreset: (name: string) => void
  /** Move, resize, add or remove tiles. A preset changes only when it is saved. */
  updateLayout: (layout: readonly GridItem[]) => void
  clearError: () => void
}

export const useLayoutStore = create<LayoutStore>((set, get) => {
  // The live arrangement and the tile set are saved on every change, so a
  // restart reopens the dashboard as it was left.
  const persistActive = (layout: readonly GridItem[]) => {
    Promise.all([
      SaveActiveLayout(serializeLayout(layout)),
      SaveActiveTiles(layout.map((l) => l.i)),
    ]).catch((e) => {
      if (hasWailsBridge()) set({ error: errMsg(e) })
    })
  }

  const writePreset = async (name: string, layout: string) => {
    set({ error: null })
    try {
      await SaveLayoutPreset(name, layout)
    } catch (e) {
      if (hasWailsBridge()) {
        set({ error: errMsg(e) })
        throw e
      }
    }
    set((s) => {
      const updated = { name, layout }
      const idx = s.presets.findIndex((p) => p.name === name)
      const presets =
        idx >= 0 ? s.presets.map((p, i) => (i === idx ? updated : p)) : [...s.presets, updated]
      return { presets, activePresetName: name }
    })
  }

  return {
    presets: [],
    activePresetName: 'Default',
    currentLayout: [],
    error: null,

    loadPresets: async () => {
      let stored: LayoutPreset[] = []
      try {
        stored = (await GetLayoutPresets()) ?? []
      } catch {
        /* no bridge, or nothing saved: the built-ins below */
      }
      // Copied before the loop below puts the new built-in in its place. A copy
      // that did not reach the disk keeps the original there for the next launch.
      const uncopied = new Set<string>()
      for (const p of stored) {
        if (!BUILT_IN.has(p.name) || !isOwnLegacyLayout(p.layout)) continue
        const copy = { name: oldName(p.name, stored), layout: p.layout }
        try {
          await SaveLayoutPreset(copy.name, copy.layout)
          stored = [...stored, copy]
        } catch {
          uncopied.add(p.name)
        }
      }
      const seed = stored.length === 0 ? DEFAULT_LAYOUT_PRESETS : stored
      const read = seed.map(readPreset)
      const presets = read.map((r) => r.preset)
      for (const [n, { preset: p, readable }] of read.entries()) {
        if (!readable || uncopied.has(p.name)) continue
        if (p.layout === seed[n].layout && stored.length > 0) continue
        try {
          await SaveLayoutPreset(p.name, p.layout)
        } catch {
          /* seeding is best effort; the list in memory is already right */
        }
      }

      let active: string | null = null
      try {
        active = (await GetActiveLayout()) || null
      } catch {
        /* as above */
      }
      const first = presets[0]
      const layout = known(
        (active && parseLayout(active)) || (first && parseLayout(first.layout)) || defaultItems(),
      )
      // The preset the dashboard was left on is the one whose layout it still is.
      const live = serializeLayout(layout)
      const match = presets.find((p) => p.layout === live)
      set({ presets, activePresetName: (match ?? first)?.name ?? 'Default', currentLayout: layout })
    },

    loadPreset: (name) => {
      const preset = get().presets.find((p) => p.name === name)
      const layout = preset && parseLayout(preset.layout)
      if (!layout) return
      set({ activePresetName: name, currentLayout: known(layout) })
      persistActive(known(layout))
    },

    savePreset: (name) => writePreset(name, serializeLayout(get().currentLayout)),

    deletePreset: async (name) => {
      set({ error: null })
      try {
        await DeleteLayoutPreset(name)
      } catch (e) {
        if (hasWailsBridge()) {
          set({ error: errMsg(e) })
          throw e
        }
      }
      const presets = get().presets.filter((p) => p.name !== name)
      set({ presets })
      if (get().activePresetName === name && presets[0]) get().loadPreset(presets[0].name)
    },

    resetPreset: (name) => {
      const builtIn = BUILT_IN.get(name)
      if (builtIn) writePreset(name, builtIn).catch(() => {})
      const saved = builtIn ?? get().presets.find((p) => p.name === name)?.layout
      const layout = saved ? parseLayout(saved) : null
      if (!layout) return
      set({ activePresetName: name, currentLayout: known(layout) })
      persistActive(known(layout))
    },

    updateLayout: (layout) => {
      const next = layout.map(({ i, x, y, w, h }) => ({ i, x, y, w, h }))
      set({ currentLayout: next })
      persistActive(next)
    },

    clearError: () => set({ error: null }),
  }
})

/** The ids of the tiles on the dashboard. */
export const usePlacedTileIds = () =>
  useLayoutStore((s) => s.currentLayout.map((l) => l.i).join(','))
    .split(',')
    .filter(Boolean)
