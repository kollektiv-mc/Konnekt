import { describe, it, expect } from 'vitest'
import type { models } from '../../../../wailsjs/go/models'
import { lastRunLine, latestRun, nodeLastRun } from './lastRun'

const rec = (over: Record<string, unknown>) => over as unknown as models.RunRecord

describe('latestRun', () => {
  const history = [
    rec({ graphId: 'a', startedAt: 100 }),
    rec({ graphId: 'a', startedAt: 300 }),
    rec({ graphId: 'b', startedAt: 900 }),
  ]

  it('picks the newest run of the graph', () => {
    expect(latestRun(history, 'a')?.startedAt).toBe(300)
  })

  it('is null for a graph that never ran', () => {
    expect(latestRun(history, 'c')).toBeNull()
  })
})

describe('lastRunLine', () => {
  it('is null without a run', () => {
    expect(lastRunLine(null)).toBeNull()
  })

  it('names the date, the time and the result in plain words', () => {
    const at = new Date(2026, 10, 30, 4, 0).getTime()
    expect(lastRunLine({ startedAt: at, status: 'success' })).toBe('Last run 30 Nov, 04:00, done')
    expect(lastRunLine({ startedAt: at, status: 'failed' })).toBe('Last run 30 Nov, 04:00, failed')
  })
})

describe('nodeLastRun', () => {
  const run = rec({
    nodes: [
      { nodeId: 'n1', status: 'success', startedAt: 1000, finishedAt: 5000 },
      { nodeId: 'n2', status: 'failed', startedAt: 1000, finishedAt: 2000, error: 'boom' },
    ],
  })

  it('is null for a block that has no record and no live news', () => {
    expect(nodeLastRun(run, 'n9', {})).toBeNull()
    expect(nodeLastRun(null, 'n1', {})).toBeNull()
  })

  it('reads result and duration from the record', () => {
    expect(nodeLastRun(run, 'n1', {})).toMatchObject({
      result: 'Done',
      failed: false,
      duration: '4 s',
    })
  })

  it('reports a recorded failure with its reason', () => {
    expect(nodeLastRun(run, 'n2', {})).toMatchObject({
      result: 'Failed',
      failed: true,
      message: 'boom',
    })
  })

  it('lets the live failure win over an older record', () => {
    expect(nodeLastRun(run, 'n1', { failure: 'now broken' })).toMatchObject({
      result: 'Failed',
      failed: true,
      message: 'now broken',
    })
  })

  it('reports live news for a block with no record yet', () => {
    expect(
      nodeLastRun(null, 'n1', { warning: 'skipped prune', downtimeMs: 130_000 }),
    ).toMatchObject({
      result: 'Done',
      failed: false,
      downtime: '2 min 10 s',
      message: 'skipped prune',
    })
  })
})
