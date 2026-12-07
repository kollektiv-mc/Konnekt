import { useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { Edge as FlowEdge } from '@xyflow/react'
import { Button } from '../../../components/ui/Button'
import { FadeText } from '../../../components/ui/FadeText'
import { Icon } from '../../../components/ui/Icon'
import { Panel } from '../../../components/ui/Panel'
import { Popover } from '../../../components/ui/Popover'
import { TextInput } from '../../../components/ui/TextInput'
import { SwitchState, Toggle } from '../../../components/ui/Toggle'
import { ChevronDown, Ellipsis, TriangleAlert } from '../../../lib/icons'
import { usePresence } from '../../../hooks/usePresence'
import type { models } from '../../../../wailsjs/go/models'
import { NO_GRAPH_KEYS } from './blockMeta'
import { EditMenuRows } from './EditMenu'
import { editMenuRows, editMenuState, type EditMenuActions } from './editMenuRows'
import { shortGraphId } from './graphId'
import type { BlockFlowNode } from './graphMapping'
import { warningRows } from './graphWarnings'
import { MenuDivider, MenuRow } from './MenuRow'
import type { RunStatus } from './runStatus'
import { WarningsMenu } from './WarningsMenu'

/** The View menu's choices. The editor owns the state; the bar only flips it. */
export interface ViewOptions {
  curvedEdges: boolean
  onToggleCurvedEdges: () => void
  snapToGrid: boolean
  onToggleSnapToGrid: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  onFitView: () => void
  blocksOpen: boolean
  onToggleBlocks: () => void
  minimap: boolean
  onToggleMinimap: () => void
}

interface ToolbarProps {
  graphs: models.Graph[]
  /** Null before anything loads, '' for a graph that has not been saved yet. */
  graphId: string | null
  graphName: string
  graphEnabled: boolean
  /** How many edits are unsaved; 0 when the canvas matches the last save. */
  changes: number
  /** The last run's time and result, as a line: "Last run 30 Nov, 04:00, done". */
  lastRun: string | null
  saving: boolean
  nodes: BlockFlowNode[]
  edges: FlowEdge[]
  defMap: Map<string, models.BlockDef>
  canUndo: boolean
  canRedo: boolean
  runStatus: RunStatus | null
  schedulerError: string | null
  warnings: models.GraphWarning[]

  // The editor owns the state and the handlers; the bar only calls them.
  onLoadGraph: (g: models.Graph) => void
  onNewGraph: () => void
  /** Opens the quick-add list with its corner at this viewport point. */
  onAdd: (at: { x: number; y: number }) => void
  /** The quick-add list is open, from this button or any other way in. */
  addOpen?: boolean
  /**
   * The add button, held by the editor so the quick-add list can tell a press
   * on it from a press outside and let its click close the list (a toggle, like
   * the bar's other menus).
   */
  addButtonRef?: RefObject<HTMLButtonElement | null>
  edit: EditMenuActions
  view: ViewOptions
  onToggleEnabled: () => void
  onRun: () => void
  onSave: () => void
  onRename: (name: string) => void
  onDuplicateGraph: () => void
  onDeleteGraph: () => void
  onErrorClick: () => void
  onRunStatusClick: (status: RunStatus) => void
  /** A warning that names a block was picked in the list: select it and show it. */
  onSelectNode: (nodeId: string) => void
}

type MenuId = 'graph' | 'edit' | 'view' | 'overflow' | 'warnings'

// The three menu buttons share one box, as on the Graph boards.
const MENU_BUTTON = 'duration-fast h-full w-14 text-base transition-colors enabled:hover:bg-hover'
const STATUS = 'shrink-0 whitespace-nowrap'

const unsavedLabel = (n: number) => `${n} unsaved ${n === 1 ? 'change' : 'changes'}`

/**
 * The editor's top row, two panels as on the Graph boards: the graph's name,
 * which opens the list of graphs, and the toolbar beside it. The toolbar has
 * the Edit, Add and View menus at the left and, at the right, what is true of
 * the graph (its last run, or how many edits are unsaved), the warning count,
 * the on/off switch, Save, Run now and the actions that act on the graph as a
 * whole. Each menu opens flush under its button.
 *
 * It holds only what is about the bar itself: which menu is open, and the draft
 * of a rename in progress. The graph, the canvas and every handler stay with the
 * editor and arrive as props.
 *
 * Run, the error and run-status indicator and the warning count stay on the
 * bar and out of every menu on purpose: they are what the user looks at
 * mid-run, and a menu hides what it holds.
 */
export function Toolbar({
  graphs,
  graphId,
  graphName,
  graphEnabled,
  changes,
  lastRun,
  saving,
  nodes,
  edges,
  defMap,
  canUndo,
  canRedo,
  runStatus,
  schedulerError,
  warnings,
  onLoadGraph,
  onNewGraph,
  onAdd,
  addOpen = false,
  addButtonRef,
  edit,
  view,
  onToggleEnabled,
  onRun,
  onSave,
  onRename,
  onDuplicateGraph,
  onDeleteGraph,
  onErrorClick,
  onRunStatusClick,
  onSelectNode,
}: ToolbarProps) {
  // One menu open at a time, so opening one is closing the others. Each
  // popover fades by a transition of its own; its presence keeps the rows drawn
  // while it plays, and a new menu opens at once while the old one is fading.
  const [menu, setMenu] = useState<MenuId | null>(null)
  const graphPresence = usePresence(menu === 'graph')
  const editPresence = usePresence(menu === 'edit')
  const viewPresence = usePresence(menu === 'view')
  const overflowPresence = usePresence(menu === 'overflow')
  const warningsPresence = usePresence(menu === 'warnings')
  const graphButton = useRef<HTMLButtonElement>(null)
  const ownAddButton = useRef<HTMLButtonElement>(null)
  const addButton = addButtonRef ?? ownAddButton
  const editButton = useRef<HTMLButtonElement>(null)
  const viewButton = useRef<HTMLButtonElement>(null)
  const overflowAnchor = useRef<HTMLDivElement>(null)
  const warningsButton = useRef<HTMLButtonElement>(null)
  // The rename draft lives in the overflow menu's own row; null is the row at
  // rest. Opening the menu clears it, so a reopen starts from the name again.
  // It is cleared on open rather than on close so the row does not flip back
  // to "Rename" while the menu is still fading out.
  const [renameDraft, setRenameDraft] = useState<string | null>(null)

  // The list goes with its last warning: a menu id left open with no button to
  // own it would open the list by itself on the next one.
  if (menu === 'warnings' && warnings.length === 0) setMenu(null)

  const toggleMenu = (id: MenuId) => {
    if (id === 'overflow' && menu !== 'overflow') setRenameDraft(null)
    setMenu((cur) => (cur === id ? null : id))
  }
  // A close that names its own menu, so a late close from one popover cannot
  // shut the menu that has since opened beside it.
  const closeMenu = (id: MenuId) => setMenu((cur) => (cur === id ? null : cur))

  const commitRename = () => {
    const name = (renameDraft ?? '').trim()
    if (name !== '' && name !== graphName) onRename(name)
    closeMenu('overflow')
  }

  // The clipboard is module state, not React state, so nothing re-renders the
  // bar when a copy lands. Opening the menu does, which is when this is read.
  const rows = editMenuRows(editMenuState({ nodes, edges, defMap, canUndo, canRedo }), edit)

  // Read when the list is drawn: the label is the node's as it is on the canvas.
  const warningList = warningRows(warnings, nodes)

  const graphLabel = graphId === null && graphs.length === 0 ? 'No graphs' : graphName || 'Untitled'

  // The rows of a fading menu are out of the accessibility tree and the tab
  // order, so a menu that is closing is not one a keystroke can still reach.
  const fading = (leaving: boolean) => ({ 'aria-hidden': leaving || undefined, inert: leaving })

  const open = (id: MenuId) => (menu === id ? 'bg-hover' : 'bg-transparent')

  return (
    <div className={`flex h-10 shrink-0 gap-1.5 ${NO_GRAPH_KEYS}`}>
      {/* The graph's name, as wide as the block crate under it. */}
      <Panel className="relative w-[220px] shrink-0">
        <button
          ref={graphButton}
          type="button"
          onClick={() => toggleMenu('graph')}
          aria-haspopup="menu"
          aria-expanded={menu === 'graph'}
          className="duration-fast enabled:hover:bg-hover flex h-full w-full items-center gap-2 bg-transparent px-3 text-left font-semibold transition-colors"
        >
          <span className="min-w-0 flex-1">
            <FadeText>{graphLabel}</FadeText>
          </span>
          {changes > 0 && (
            <span
              className="bg-warning size-1.5 shrink-0"
              role="img"
              aria-label="Unsaved changes"
            />
          )}
          <Icon icon={ChevronDown} size="xs" className="text-text-muted shrink-0" />
        </button>
        <Popover
          open={menu === 'graph'}
          onClose={() => closeMenu('graph')}
          dismiss="pointerdown"
          trigger={graphButton}
          width={220}
          maxHeight={280}
          align="left"
        >
          {graphPresence.mounted && (
            <div {...fading(graphPresence.leaving)} className="p-1">
              {graphs.length === 0 && graphId !== '' && (
                <div className="text-text-muted px-3 py-2">No graphs</div>
              )}
              {graphs.map((g) => (
                <MenuRow
                  key={g.id}
                  label={g.name || g.id}
                  active={g.id === graphId}
                  trailing={
                    g.id === graphId ? undefined : (
                      <span className="text-text-faint">{shortGraphId(g.id)}</span>
                    )
                  }
                  onClick={() => {
                    onLoadGraph(g)
                    closeMenu('graph')
                  }}
                />
              ))}
              {graphId === '' && (
                <MenuRow
                  active
                  label={graphName || 'Untitled'}
                  onClick={() => closeMenu('graph')}
                />
              )}
              <MenuDivider />
              <MenuRow
                label="New graph"
                onClick={() => {
                  onNewGraph()
                  closeMenu('graph')
                }}
              />
            </div>
          )}
        </Popover>
      </Panel>

      <Panel as="div" className="flex-1 flex-row! items-stretch pr-2">
        <div className="relative flex shrink-0">
          <button
            ref={editButton}
            type="button"
            className={`${MENU_BUTTON} ${open('edit')}`}
            onClick={() => toggleMenu('edit')}
          >
            Edit
          </button>
          <Popover
            open={menu === 'edit'}
            onClose={() => closeMenu('edit')}
            dismiss="pointerdown"
            trigger={editButton}
            width={248}
            align="left"
          >
            {editPresence.mounted && (
              <div {...fading(editPresence.leaving)}>
                <EditMenuRows
                  rows={rows}
                  active={menu === 'edit'}
                  onDone={() => closeMenu('edit')}
                />
              </div>
            )}
          </Popover>
        </div>

        {/* Add: the quick-add list, which is not a popover of ours, so the
            button closes whatever menu is open and says where its corner goes. */}
        <div className="relative flex shrink-0">
          <button
            ref={addButton}
            type="button"
            className={`${MENU_BUTTON} ${addOpen ? 'bg-hover' : 'bg-transparent'}`}
            onClick={() => {
              setMenu(null)
              const r = addButton.current?.getBoundingClientRect()
              onAdd(r ? { x: r.left, y: r.bottom } : { x: 0, y: 0 })
            }}
          >
            Add
          </button>
        </div>

        {/* View: how the canvas looks and behaves. These rows stay open when
            flipped, so a choice shows on the canvas beside the menu and the
            next one is a click away. */}
        <div className="relative flex shrink-0">
          <button
            ref={viewButton}
            type="button"
            className={`${MENU_BUTTON} ${open('view')}`}
            onClick={() => toggleMenu('view')}
          >
            View
          </button>
          <Popover
            open={menu === 'view'}
            onClose={() => closeMenu('view')}
            dismiss="pointerdown"
            trigger={viewButton}
            width={228}
            align="left"
          >
            {viewPresence.mounted && (
              <div {...fading(viewPresence.leaving)} className="p-1">
                <MenuRow
                  label="Curved connectors"
                  checked={view.curvedEdges}
                  onClick={view.onToggleCurvedEdges}
                />
                <MenuRow
                  label="Snap to grid"
                  checked={view.snapToGrid}
                  onClick={view.onToggleSnapToGrid}
                />
                <MenuDivider />
                <MenuRow label="Zoom in" onClick={view.onZoomIn} />
                <MenuRow label="Zoom out" onClick={view.onZoomOut} />
                <MenuRow label="Fit view" onClick={view.onFitView} />
                <MenuDivider />
                <MenuRow
                  label="Blocks panel"
                  checked={view.blocksOpen}
                  onClick={view.onToggleBlocks}
                />
                <MenuRow label="Minimap" checked={view.minimap} onClick={view.onToggleMinimap} />
              </div>
            )}
          </Popover>
        </div>

        {/* The status takes the gap and is right-aligned in it, so it grows into
            room nothing else is using. IPC errors and a failed run stay until
            clicked: two words here, whatever the message, which is in a bubble
            that the click brings back if it was dismissed or its category is
            turned off. */}
        <div className="ml-auto flex min-w-0 items-center gap-2">
          {schedulerError ? (
            <button
              type="button"
              onClick={onErrorClick}
              className={`text-danger bg-transparent ${STATUS}`}
            >
              Scheduler error
            </button>
          ) : runStatus?.failed ? (
            <button
              type="button"
              onClick={() => onRunStatusClick(runStatus)}
              className={`text-danger bg-transparent ${STATUS}`}
            >
              {runStatus.text}
            </button>
          ) : (
            <span className={`text-text-muted mr-1.5 ${STATUS}`}>
              {runStatus?.text ?? (changes > 0 ? unsavedLabel(changes) : lastRun)}
            </span>
          )}

          {/* The count opens a list of the warnings by block. */}
          {warnings.length > 0 && (
            <div className="relative flex shrink-0">
              <button
                ref={warningsButton}
                type="button"
                onClick={() => toggleMenu('warnings')}
                className={`text-warning duration-fast enabled:hover:bg-hover flex items-center gap-1 px-2 py-1.5 transition-colors ${open('warnings')}`}
                aria-label={warnings.length === 1 ? '1 warning' : `${warnings.length} warnings`}
                aria-haspopup="menu"
                aria-expanded={menu === 'warnings'}
              >
                <Icon icon={TriangleAlert} size="xs" />
                {warnings.length}
              </button>
              <Popover
                open={menu === 'warnings'}
                onClose={() => closeMenu('warnings')}
                dismiss="pointerdown"
                trigger={warningsButton}
                width={320}
                maxHeight={280}
                align="right"
              >
                {warningsPresence.mounted && (
                  <div {...fading(warningsPresence.leaving)}>
                    <WarningsMenu
                      rows={warningList}
                      onPick={(id) => {
                        onSelectNode(id)
                        closeMenu('warnings')
                      }}
                    />
                  </div>
                )}
              </Popover>
            </div>
          )}

          {graphId && (
            <label className="text-text-secondary mr-1 flex items-center gap-2">
              <Toggle checked={graphEnabled} onChange={onToggleEnabled} label="Enabled" />
              <SwitchState on={graphEnabled} />
            </label>
          )}
          <Button className="self-center" onClick={onSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
          {graphId && (
            <Button variant="accent" className="self-center" onClick={onRun}>
              Run now
            </Button>
          )}

          {/* Overflow: what acts on the graph as a whole rather than on its nodes. */}
          <div ref={overflowAnchor} className="relative flex shrink-0 self-center">
            <Button
              aria-label="Graph actions"
              aria-haspopup="menu"
              aria-expanded={menu === 'overflow'}
              onClick={() => toggleMenu('overflow')}
            >
              <Icon icon={Ellipsis} size="sm" />
            </Button>
            <Popover
              open={menu === 'overflow'}
              onClose={() => closeMenu('overflow')}
              dismiss="pointerdown"
              trigger={overflowAnchor}
              width={200}
              align="right"
            >
              {overflowPresence.mounted && (
                <div {...fading(overflowPresence.leaving)} className="p-1">
                  {renameDraft === null ? (
                    <MenuRow label="Rename" onClick={() => setRenameDraft(graphName)} />
                  ) : (
                    <div className={NO_GRAPH_KEYS}>
                      <TextInput
                        autoFocus
                        label="Graph name"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onFocus={(e) => e.currentTarget.select()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename()
                          else if (e.key === 'Escape') {
                            // Escape closes the maximized tile from a window listener;
                            // here it only backs out of the rename.
                            e.stopPropagation()
                            setRenameDraft(null)
                          }
                        }}
                        className="w-full"
                      />
                    </div>
                  )}
                  <MenuRow
                    label="Duplicate graph"
                    disabled={!graphId || saving}
                    onClick={() => {
                      onDuplicateGraph()
                      closeMenu('overflow')
                    }}
                  />
                  <MenuDivider />
                  <MenuRow
                    label="Delete graph"
                    danger
                    disabled={!graphId}
                    onClick={() => {
                      onDeleteGraph()
                      closeMenu('overflow')
                    }}
                  />
                </div>
              )}
            </Popover>
          </div>
        </div>
      </Panel>
    </div>
  )
}
