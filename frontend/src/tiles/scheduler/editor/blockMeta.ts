import type { models } from '../../../../wailsjs/go/models'

export const CATEGORY_ORDER = ['trigger', 'data', 'action', 'control', 'notify']

export function orderedCategories(defs: { category: string }[]): string[] {
  const present = [...new Set(defs.map((d) => d.category))]
  return [
    ...CATEGORY_ORDER.filter((c) => present.includes(c)),
    ...present.filter((c) => !CATEGORY_ORDER.includes(c)),
  ]
}

export const CATEGORY_COLOR: Record<string, string> = {
  trigger: '#7c3aed',
  action: '#0369a1',
  control: '#b45309',
  notify: '#047857',
  data: '#0e7490',
}

/** The singular name the Add menu shows and the plural the crate headings use. */
const CATEGORY_LABEL: Record<string, [singular: string, plural: string]> = {
  trigger: ['Trigger', 'Triggers'],
  data: ['Data', 'Data'],
  action: ['Action', 'Actions'],
  control: ['Control', 'Control'],
  notify: ['Notify', 'Notify'],
}

export function categoryLabel(cat: string, plural = false): string {
  const names = CATEGORY_LABEL[cat]
  if (names) return names[plural ? 1 : 0]
  return cat.charAt(0).toUpperCase() + cat.slice(1)
}

// Control ports, and the wire leaving one takes its colour
export const CTRL_PORT_COLOR: Record<string, string> = {
  trigger: '#7c3aed',
  onComplete: '#22c55e',
  onFailed: '#ef4444',
  onTrue: '#22c55e',
  onFalse: '#f97316',
  onUpdate: '#f59e0b',
  onUpToDate: '#22c55e',
}

// Data ports, coloured by type
export const PORT_TYPE_COLOR: Record<string, string> = {
  string: '#60a5fa',
  number: '#a3e635',
  bool: '#fb923c',
}

/**
 * What an unrecognised category or port is drawn in.
 *
 * The lookups below are keyed by strings the backend supplies, so every call
 * site needs an answer for one it does not know. Those answers were spelled out
 * as literals at twelve call sites across four files (#163), which is the same
 * value twelve chances to drift. The accessors are the single place instead.
 */
const PALETTE_FALLBACK = '#6b7280'

/** An unnamed control input, distinct from the green of a completed output. */
export const CTRL_PORT_FALLBACK_IN = '#94a3b8'
/** An unnamed control output, which is nearly always a completion. */
export const CTRL_PORT_FALLBACK_OUT = CTRL_PORT_COLOR.onComplete
/** A data port whose type the graph could not resolve yet (portTypes.ts). */
export const UNRESOLVED_PORT_COLOR = PALETTE_FALLBACK

export const categoryColor = (cat: string): string => CATEGORY_COLOR[cat] ?? PALETTE_FALLBACK

/** A data port's colour, defaulting to the string hue an untyped port carries. */
export const portTypeColor = (type: string): string =>
  PORT_TYPE_COLOR[type] ?? PORT_TYPE_COLOR.string

/**
 * The stroke a data edge is drawn with, dashed to separate it from a control
 * edge at a glance.
 *
 * It is PORT_TYPE_COLOR.string rather than a colour of its own, because the
 * edge is the wire leaving a string port and the two have to agree. It was
 * spelled out as a literal in two separate files before (#163), so changing the
 * string port's colour left the edges behind.
 */
export const DATA_EDGE_STYLE = {
  strokeDasharray: '4 2',
  stroke: PORT_TYPE_COLOR.string,
} as const

/**
 * React Flow's opt-out class, on every piece of editor chrome.
 *
 * Its key handling is bound to `document`, not to the canvas, and the only
 * thing that stops it is `isInputDOMNode`: INPUT, SELECT, TEXTAREA,
 * contenteditable, or anything inside an element carrying this class. A BUTTON
 * is none of those, and the library only checks for one to decide whether to
 * call preventDefault, not whether to act.
 *
 * That matters since Backspace joined Delete as a delete key (#159). The config
 * panel's preset fields are buttons now rather than native selects (#160), and
 * the panel is showing the selected node, so a Backspace meant for a field
 * would have deleted the very node being edited. The toolbar, palette and
 * quick-add menu are all buttons too.
 */
export const NO_GRAPH_KEYS = 'nokey'

// ── Block effects ───────────────────────────────────────────────────────────

/**
 * The one effect value: running the block takes the server down. Mirrors
 * EffectStopsServer in backend/services/scheduler_effects.go.
 */
export const NODE_EFFECT_STOPS_SERVER = 'stopsServer'

// action.command's two options that stop the server. They are sentinels the
// executor switches on rather than commands (scheduler_blocks.go), which is
// why the effect can be read from config at all.
const COMMAND_BLOCK_ID = 'action.command'
const COMMAND_PORT_ID = 'command'
const STOPPING_COMMANDS = ['__stop__', '__restart__']

/**
 * The effects of one node: what its block declares, plus what its config adds.
 *
 * action.command cannot declare stopsServer, because only its Stop and Restart
 * options stop anything, so the effect is read from the node's configured
 * command. A command wired in on the data port is not known until run time (the
 * wired value outranks the config field), so a node with that port connected
 * gets none. That is inferred rather than guaranteed: the wired value could be a
 * stop sentinel from a Constant block, and nothing here evaluates it.
 *
 * Mirrors nodeEffects in backend/services/scheduler_effects.go;
 * testdata/block_effects_cases.json holds the cases both sides must agree on.
 */
export function nodeEffects(
  def: Pick<models.BlockDef, 'effects'> | undefined,
  type: string,
  config: Record<string, unknown> | undefined,
  commandWired: boolean,
): string[] {
  const out = new Set<string>(def?.effects ?? [])
  if (type === COMMAND_BLOCK_ID && !commandWired) {
    const cmd = config?.[COMMAND_PORT_ID]
    if (typeof cmd === 'string' && STOPPING_COMMANDS.includes(cmd)) {
      out.add(NODE_EFFECT_STOPS_SERVER)
    }
  }
  return [...out]
}

/** Whether a saved graph has a data edge into the node's command port. */
export function isCommandWired(nodeId: string, edges: readonly models.Edge[]): boolean {
  return edges.some(
    (e) => e.kind === 'data' && e.target === nodeId && e.targetPort === COMMAND_PORT_ID,
  )
}

/**
 * The same question asked of the editor's canvas edges, whose ports are handle
 * ids (`data:<port>`, see BlockNode) rather than a kind and a port.
 */
export function isCommandHandleWired(
  nodeId: string,
  edges: readonly { target: string; targetHandle?: string | null }[],
): boolean {
  return edges.some((e) => e.target === nodeId && e.targetHandle === `data:${COMMAND_PORT_ID}`)
}

/** Whether any node of a saved graph stops the server. */
export function graphStopsServer(
  g: Pick<models.Graph, 'nodes' | 'edges'>,
  defs: ReadonlyMap<string, models.BlockDef>,
): boolean {
  const edges = g.edges ?? []
  return (g.nodes ?? []).some((n) =>
    nodeEffects(defs.get(n.type), n.type, n.config, isCommandWired(n.id, edges)).includes(
      NODE_EFFECT_STOPS_SERVER,
    ),
  )
}

/**
 * The ids of the enabled graphs that stop the server, for the tile's summaries.
 * Disabled graphs are left out because "next downtime" is a promise about a
 * schedule that is armed.
 */
export function stoppingGraphIds(
  graphs: readonly models.Graph[],
  blockDefs: readonly models.BlockDef[],
): Set<string> {
  const defs = new Map(blockDefs.map((d) => [d.id, d]))
  return new Set(graphs.filter((g) => g.enabled && graphStopsServer(g, defs)).map((g) => g.id))
}
