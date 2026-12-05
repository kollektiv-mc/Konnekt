import { useState } from 'react'
import type { models } from '../../../../wailsjs/go/models'
import { categoryColor, categoryLabel, NO_GRAPH_KEYS, orderedCategories } from './blockMeta'
import { blockEntries, groupKey } from './blockGroups'
import { useSettingsStore } from '../../../stores/useSettingsStore'
import { Tooltip } from '../../../components/ui/Tooltip'
import { Icon } from '../../../components/ui/Icon'
import { IconButton } from '../../../components/ui/IconButton'
import { Panel } from '../../../components/ui/Panel'
import { TextInput } from '../../../components/ui/TextInput'
import { ChevronDown, ChevronLeft, ChevronRight, Package } from '../../../lib/icons'

interface Props {
  blockDefs: models.BlockDef[]
  onAdd: (def: models.BlockDef) => void
}

const HEADING =
  'hover:bg-hover flex w-full cursor-pointer items-center gap-2 bg-transparent px-3 py-2 text-left font-semibold transition-colors'
const BLOCK_ROW = 'hover:bg-hover cursor-grab py-1.5 pr-3 select-none'

function matches(def: models.BlockDef, query: string): boolean {
  return [def.label, def.group ?? '', def.category, def.description ?? ''].some((s) =>
    s.toLowerCase().includes(query),
  )
}

/**
 * The block crate: every block, by category, to click or drag onto the canvas.
 * Closed, it is gone and the canvas's own button brings it back (PaletteToggle).
 * A search narrows it to the blocks that match, with every category open.
 */
export function BlockPalette({ blockDefs, onAdd }: Props) {
  const { settings, update } = useSettingsStore()
  const [search, setSearch] = useState('')
  if (settings.schedulerPaletteCollapsed) return null
  const closed = settings.schedulerPaletteClosedCategories
  const openGroups = settings.schedulerPaletteOpenGroups
  const query = search.trim().toLowerCase()
  const searching = query !== ''

  // Swallowed: `update` reverts the setting itself on a refused write, and
  // the settings modal shows why.
  const toggleCategory = (cat: string) =>
    update({ schedulerPaletteClosedCategories: { ...closed, [cat]: !closed[cat] } }).catch(() => {})
  const toggleGroup = (key: string) =>
    update({ schedulerPaletteOpenGroups: { ...openGroups, [key]: !openGroups[key] } }).catch(
      () => {},
    )

  // One block row, for the category list and for the members of an open group
  // alike. The drag payload is the block's own id wherever the row sits, so a
  // grouped block lands on the canvas exactly like a loose one.
  const blockRow = (def: models.BlockDef, indent: string) => (
    <Tooltip key={def.id} text={def.description}>
      <div
        draggable
        onClick={() => onAdd(def)}
        onDragStart={(e) => e.dataTransfer.setData('blockType', def.id)}
        className={`${BLOCK_ROW} ${indent}`}
      >
        {def.label}
      </div>
    </Tooltip>
  )

  const shown = searching ? blockDefs.filter((d) => matches(d, query)) : blockDefs

  return (
    <Panel as="aside" aria-label="Blocks" className={`w-[220px] shrink-0 ${NO_GRAPH_KEYS}`}>
      <div className="flex shrink-0 items-center gap-2 p-3">
        <h2 className="m-0 flex-1 text-base font-semibold">Blocks</h2>
        <IconButton
          label="Close blocks"
          className="size-[18px]!"
          onClick={() => togglePanel(update)}
        >
          <Icon icon={ChevronLeft} size="xs" />
        </IconButton>
      </div>
      <div className="shrink-0 px-3 pb-2">
        <TextInput
          label="Search blocks"
          placeholder="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-3">
        {searching && shown.length === 0 && (
          <p className="text-text-muted m-0 px-3 py-2">No blocks</p>
        )}
        {orderedCategories(blockDefs).map((cat) => {
          const defs = shown.filter((d) => d.category === cat)
          if (defs.length === 0) return null
          const isClosed = !searching && !!closed[cat]
          return (
            <div key={cat}>
              <button
                type="button"
                aria-expanded={!isClosed}
                onClick={() => toggleCategory(cat)}
                disabled={searching}
                className={HEADING}
              >
                <span
                  aria-hidden
                  className="size-2 shrink-0"
                  // eslint-disable-next-line no-restricted-syntax -- colour varies per block category (CATEGORY_COLOR)
                  style={{ background: categoryColor(cat) }}
                />
                <span className="flex-1">{categoryLabel(cat, true)}</span>
                <Icon
                  icon={isClosed ? ChevronRight : ChevronDown}
                  size="xs"
                  className="text-text-muted"
                />
              </button>

              {!isClosed &&
                (searching
                  ? defs.map((def) => blockRow(def, 'pl-7'))
                  : blockEntries(defs).map((entry) => {
                      if (entry.kind === 'block') return blockRow(entry.def, 'pl-7')
                      const key = groupKey(cat, entry.name)
                      const isOpen = !!openGroups[key]
                      return (
                        <div key={key}>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => toggleGroup(key)}
                            className="text-text-secondary hover:bg-hover flex w-full cursor-pointer items-center gap-1 bg-transparent py-1.5 pr-3 pl-7 text-left transition-colors"
                          >
                            <Icon icon={isOpen ? ChevronDown : ChevronRight} size="xs" />
                            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                          </button>
                          {isOpen && entry.defs.map((def) => blockRow(def, 'pl-10'))}
                        </div>
                      )
                    }))}
            </div>
          )
        })}
      </div>
    </Panel>
  )
}

type SettingsUpdate = ReturnType<typeof useSettingsStore.getState>['update']

// Closing and opening are the one setting, flipped from the crate's header and from the canvas.
function togglePanel(update: SettingsUpdate) {
  const collapsed = useSettingsStore.getState().settings.schedulerPaletteCollapsed
  update({ schedulerPaletteCollapsed: !collapsed }).catch(() => {})
}

/**
 * Opens the crate again once it is closed: a cube in the canvas's top-left
 * corner. A miss lands on the canvas rather than outside the tile, where a
 * click would close the editor or raise the unsaved-changes prompt.
 */
export function PaletteToggle() {
  const update = useSettingsStore((s) => s.update)
  const collapsed = useSettingsStore((s) => s.settings.schedulerPaletteCollapsed)
  if (!collapsed) return null
  return (
    <button
      type="button"
      onClick={() => togglePanel(update)}
      aria-label="Open blocks"
      aria-expanded={false}
      className={`bg-hover text-text-secondary enabled:hover:bg-active-surface hover:text-text-primary absolute top-2 left-2 z-10 flex size-7 cursor-pointer items-center justify-center transition-colors ${NO_GRAPH_KEYS}`}
    >
      <Icon icon={Package} size="sm" />
    </button>
  )
}
