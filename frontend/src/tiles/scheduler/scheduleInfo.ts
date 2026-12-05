import type { models } from '../../../wailsjs/go/models'
import { isCommandWired, nodeEffects, NODE_EFFECT_STOPS_SERVER } from './editor/blockMeta'

export type DefMap = ReadonlyMap<string, models.BlockDef>

export const defMapOf = (defs: readonly models.BlockDef[]): DefMap =>
  new Map(defs.map((d) => [d.id, d]))

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const SOON_MS = 24 * 3_600_000

// ── When a schedule fires ───────────────────────────────────────────────────

/** "Sundays 04:00" for a list, "Sundays at 04:00" for a sentence. */
export interface When {
  short: string
  long: string
}

const when = (day: string, time: string): When => ({
  short: `${day} ${time}`,
  long: `${day} at ${time}`,
})
const plain = (text: string): When => ({ short: text, long: text })

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (h: number, m: number) => `${pad(h)}:${pad(m)}`

/** The weekdays a cron field names, 0 being Sunday; null for a form not understood. */
function cronDays(field: string): number[] | null {
  const days = new Set<number>()
  for (const part of field.split(',')) {
    const range = /^(\d)(?:-(\d))?$/.exec(part)
    if (!range) return null
    const from = Number(range[1])
    const to = range[2] === undefined ? from : Number(range[2])
    if (from > 7 || to > 7 || to < from) return null
    for (let d = from; d <= to; d++) days.add(d % 7)
  }
  return [...days].sort((a, b) => a - b)
}

function dayWord(days: number[]): string {
  const key = days.join()
  if (key === '1,2,3,4,5') return 'Weekdays'
  if (key === '0,6') return 'Weekends'
  if (days.length === 1) return `${DAYS[days[0]]}s`
  return days.map((d) => DAYS[d].slice(0, 3)).join(', ')
}

/** The cron forms people write by hand; anything else reads as the expression itself. */
export function describeCron(expr: string): When {
  const f = expr.trim().split(/\s+/)
  if (f.length !== 5) return plain(expr.trim())
  const [m, h, dom, mon, dow] = f
  const every = /^\*\/(\d+)$/.exec(m)
  if (every && h === '*' && dom === '*' && mon === '*' && dow === '*') {
    return plain(`Every ${every[1]} min`)
  }
  if (!/^\d+$/.test(m) || dom !== '*' || mon !== '*') return plain(expr.trim())
  if (h === '*' && dow === '*') return plain(`Hourly at :${pad(Number(m))}`)
  if (!/^\d+$/.test(h)) return plain(expr.trim())
  const time = clock(Number(h), Number(m))
  if (dow === '*') return when('Daily', time)
  const days = cronDays(dow)
  return days ? when(dayWord(days), time) : plain(expr.trim())
}

function describeInterval(minutes: number): When {
  if (minutes > 0 && minutes % 60 === 0) return plain(`Every ${minutes / 60} h`)
  return plain(minutes === 1 ? 'Every minute' : `Every ${minutes} min`)
}

export function isTrigger(node: models.Node, defs: DefMap): boolean {
  return defs.get(node.type)?.isTrigger ?? node.type.startsWith('trigger.')
}

/** What one trigger block says about when it fires. */
export function describeTriggerNode(node: models.Node, defs: DefMap): When {
  const cfg = node.config ?? {}
  if (node.type === 'trigger.cron' && typeof cfg.cron === 'string') return describeCron(cfg.cron)
  if (node.type === 'trigger.timeOfDay' && typeof cfg.time === 'string') {
    return when('Daily', cfg.time)
  }
  if (node.type === 'trigger.interval') return describeInterval(Number(cfg.intervalMinutes) || 0)
  return plain(defs.get(node.type)?.label ?? node.type)
}

/** What starts the schedule, from its first trigger block; null when it has none. */
export function describeTrigger(g: models.Graph, defs: DefMap): When | null {
  const node = (g.nodes ?? []).find((n) => isTrigger(n, defs))
  return node ? describeTriggerNode(node, defs) : null
}

const startOfDay = (ms: number) => new Date(ms).setHours(0, 0, 0, 0)

/** "at 05:00" for a run today, "on 7 Dec" for any other day. */
export function nextRunPhrase(next: number, now = Date.now()): string {
  const d = new Date(next)
  if (startOfDay(next) <= startOfDay(now)) return `at ${clock(d.getHours(), d.getMinutes())}`
  return `on ${d.getDate()} ${d.toLocaleString([], { month: 'short' })}`
}

/** The clock time of an upcoming run, with the weekday once it is further off than a day. */
export function runTime(next: number, now = Date.now()): string {
  const d = new Date(next)
  const time = clock(d.getHours(), d.getMinutes())
  return next - now < SOON_MS ? time : `${DAYS[d.getDay()].slice(0, 3)} ${time}`
}

/** The enabled schedules that fire within the next 24 hours, soonest first. */
export function upcoming(
  graphs: readonly models.Graph[],
  nextRuns: Record<string, number>,
  now = Date.now(),
): { graph: models.Graph; at: number }[] {
  return graphs
    .filter((g) => g.enabled)
    .map((graph) => ({ graph, at: nextRuns[graph.id] ?? 0 }))
    .filter((r) => r.at > now && r.at - now < SOON_MS)
    .sort((a, b) => a.at - b.at)
}

// ── The chain of blocks ─────────────────────────────────────────────────────

export interface ChainBranch {
  id: string
  /** The port the branch leaves its step by, as the editor names it. */
  port: string
  title: string
}

export interface ChainStep {
  id: string
  /** The block's name, as the palette gives it. */
  label: string
  /** The block's name, or when a trigger fires. */
  title: string
  /** What the block does, or that it stops the server. */
  detail: string | null
  /** Blocks that run when this step fails, drawn under it. */
  branches: ChainBranch[]
}

const FAILURE_PORT = 'onFailed'

function blockTitle(node: models.Node, defs: DefMap): string {
  return defs.get(node.type)?.label ?? node.type
}

const unitOf = (label: string) => /\(([^)]+)\)\s*$/.exec(label)?.[1] ?? ''
const bare = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, '')

/**
 * The one thing about a block worth a line under its name: its first text
 * field with a value (a URL, a message, a bucket), else its first choice, else
 * its first number. Choices and presets read as the label the editor shows.
 */
function configDetail(node: models.Node, def: models.BlockDef | undefined): string | null {
  const fields = (def?.configSchema ?? []).filter((f) => !f.key.startsWith('_'))
  const value = (f: models.ConfigField) => node.config?.[f.key]
  const text = (f: models.ConfigField) => typeof value(f) === 'string' && value(f) !== ''
  const shown = (f: models.ConfigField) =>
    f.options?.find((o) => o.value === value(f))?.label ??
    String(value(f)).replace(/^https?:\/\//, '')
  const free = fields.find((f) => f.type !== 'select' && text(f))
  if (free) return shown(free)
  const choice = fields.find((f) => f.type === 'select' && text(f))
  if (choice) return shown(choice)
  const num = fields.find((f) => typeof value(f) === 'number')
  if (!num) return null
  const unit = unitOf(num.label)
  return unit ? `${value(num)} ${unit}` : `${bare(num.label)}: ${value(num)}`
}

/** A block under a failure port: its name, and what it says in quotes. */
function branchTitle(node: models.Node, defs: DefMap): string {
  const detail = configDetail(node, defs.get(node.type))
  return detail ? `${blockTitle(node, defs)} "${detail}"` : blockTitle(node, defs)
}

export function stopsServer(node: models.Node, g: models.Graph, defs: DefMap): boolean {
  return nodeEffects(
    defs.get(node.type),
    node.type,
    node.config,
    isCommandWired(node.id, g.edges ?? []),
  ).includes(NODE_EFFECT_STOPS_SERVER)
}

/**
 * The blocks of a schedule in the order they run, one column per step. A block
 * sits one column after the latest block that feeds it, so blocks that run
 * together stack. Blocks reached only by a failure port hang under the block
 * that raises it, and a block wired to nothing is left out: it never runs.
 */
export function scheduleChain(g: models.Graph, defs: DefMap): ChainStep[][] {
  const nodes = g.nodes ?? []
  const control = (g.edges ?? []).filter((e) => e.kind === 'control')
  const main = control.filter((e) => e.sourcePort !== FAILURE_PORT)

  const level = new Map<string, number>()
  for (const n of nodes) if (isTrigger(n, defs)) level.set(n.id, 0)
  // One pass per block is enough for any chain, and bounds a cycle.
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false
    for (const e of main) {
      const from = level.get(e.source)
      if (from !== undefined && (level.get(e.target) ?? -1) < from + 1) {
        level.set(e.target, from + 1)
        changed = true
      }
    }
    if (!changed) break
  }

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const columns: ChainStep[][] = []
  const placed = nodes
    .filter((n) => level.has(n.id))
    .sort((a, b) => (a.position?.y ?? 0) - (b.position?.y ?? 0))
  for (const n of placed) {
    const def = defs.get(n.type)
    const lvl = level.get(n.id) ?? 0
    const trigger = lvl === 0 ? describeTriggerNode(n, defs) : null
    const branches = control
      .filter((e) => e.source === n.id && e.sourcePort === FAILURE_PORT && !level.has(e.target))
      .flatMap((e) => {
        const target = byId.get(e.target)
        return target
          ? [
              {
                id: target.id,
                port: e.sourcePort,
                title: branchTitle(target, defs),
              },
            ]
          : []
      })
    ;(columns[lvl] ??= []).push({
      id: n.id,
      label: blockTitle(n, defs),
      title: trigger?.short ?? blockTitle(n, defs),
      detail: trigger ? null : stopsServer(n, g, defs) ? 'Stops the server' : configDetail(n, def),
      branches,
    })
  }
  return columns.filter(Boolean)
}

/** The block names along the chain, for a face's chips. */
export function chainLabels(g: models.Graph, defs: DefMap): string[] {
  return scheduleChain(g, defs)
    .flat()
    .map((s) => s.label)
}

// ── Runs ────────────────────────────────────────────────────────────────────

/** A span as the boards write it: "4 min 12 s", "48 s", "1 h 5 min". */
export function fmtSpan(ms: number): string {
  const secs = Math.max(0, Math.round(ms / 1000))
  if (secs >= 3600) return `${Math.floor(secs / 3600)} h ${Math.floor((secs % 3600) / 60)} min`
  if (secs >= 60) return `${Math.floor(secs / 60)} min ${secs % 60} s`
  return `${secs} s`
}

/** How long the server was down in a run: what its blocks reported. */
export function downtimeOf(run: models.RunRecord): number {
  return (run.nodes ?? []).reduce((sum, n) => sum + (n.downtimeMs ?? 0), 0)
}

/** The newest finished run of one schedule; `runs` is newest first, as the backend sends it. */
export function lastRunOf(runs: readonly models.RunRecord[], graphId: string) {
  return runs.find((r) => r.graphId === graphId && r.status !== 'running' && r.status !== 'skipped')
}

export function resultWord(run: models.RunRecord): string {
  if (run.status === 'failed') return 'Failed'
  if (run.status === 'running') return 'Running'
  if (run.status === 'skipped') return 'Skipped'
  return 'Done'
}

const TRIGGER_WORDS: Record<string, string> = { manual: 'Manual', time: 'Schedule' }

export function triggerWord(trigger: string): string {
  return TRIGGER_WORDS[trigger] ?? 'Event'
}
