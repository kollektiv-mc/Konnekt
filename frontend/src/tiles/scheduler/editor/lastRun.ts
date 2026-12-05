import type { models } from '../../../../wailsjs/go/models'
import { fmtDowntime } from '../../../lib/format'

const RESULT_WORD: Record<string, string> = {
  success: 'done',
  failed: 'failed',
  skipped: 'skipped',
  running: 'running',
}

const word = (status: string): string => RESULT_WORD[status] ?? status

/** The graph's newest run in a server's history, or null when it has none. */
export function latestRun(
  history: readonly models.RunRecord[],
  graphId: string,
): models.RunRecord | null {
  let best: models.RunRecord | null = null
  for (const rec of history) {
    if (rec.graphId === graphId && (!best || rec.startedAt > best.startedAt)) best = rec
  }
  return best
}

/** "Last run 30 Nov, 04:00, done", the toolbar's line when nothing is unsaved. */
export function lastRunLine(
  rec: Pick<models.RunRecord, 'startedAt' | 'status'> | null,
): string | null {
  if (!rec) return null
  const at = new Date(rec.startedAt).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  return `Last run ${at}, ${word(rec.status)}`
}

/** What the inspector says about one block's part in the last run. */
export interface NodeLastRun {
  result: string
  failed: boolean
  duration?: string
  downtime?: string
  /** A failure's reason, or what the block could not finish. */
  message?: string
}

/** What the live run events know about the block, which is newer than the history. */
export interface LiveNodeRun {
  failure?: string
  warning?: string
  downtimeMs?: number
}

/**
 * One block's last run: its record in the newest run, with the live run's
 * failure, warning and downtime laid over it, since the events arrive before
 * the history is read again. Null when the block has not run.
 */
export function nodeLastRun(
  rec: models.RunRecord | null,
  nodeId: string,
  live: LiveNodeRun,
): NodeLastRun | null {
  const node = rec?.nodes?.find((n) => n.nodeId === nodeId)
  const failed = live.failure !== undefined || node?.status === 'failed'
  if (!node && live.failure === undefined && live.warning === undefined) return null
  const downtimeMs = live.downtimeMs ?? node?.downtimeMs
  const message = live.failure || node?.error || live.warning || node?.warning
  return {
    result: failed
      ? 'Failed'
      : node
        ? word(node.status).replace(/^./, (c) => c.toUpperCase())
        : 'Done',
    failed,
    duration: node?.finishedAt ? fmtDowntime(node.finishedAt - node.startedAt) : undefined,
    downtime: downtimeMs ? fmtDowntime(downtimeMs) : undefined,
    message: message || undefined,
  }
}
