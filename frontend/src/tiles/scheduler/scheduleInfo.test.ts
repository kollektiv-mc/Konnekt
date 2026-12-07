import { describe, it, expect } from 'vitest'
import { models } from '../../../wailsjs/go/models'
import {
  chainLabels,
  defMapOf,
  describeCron,
  describeTrigger,
  downtimeOf,
  fmtSpan,
  lastRunOf,
  nextRunPhrase,
  runTime,
  scheduleChain,
  upcoming,
} from './scheduleInfo'

const defs = defMapOf([
  models.BlockDef.createFrom({
    id: 'trigger.cron',
    category: 'trigger',
    label: 'Cron Schedule',
    isTrigger: true,
  }),
  models.BlockDef.createFrom({
    id: 'action.command',
    category: 'action',
    label: 'Command',
    configSchema: [
      {
        key: 'command',
        label: 'Command',
        type: 'command',
        options: [
          { label: 'Restart Server', value: '__restart__' },
          { label: 'Save All', value: 'save-all' },
        ],
      },
    ],
  }),
  models.BlockDef.createFrom({
    id: 'action.delay',
    category: 'action',
    label: 'Delay',
    configSchema: [{ key: 'seconds', label: 'Delay (seconds)', type: 'number' }],
  }),
  models.BlockDef.createFrom({
    id: 'action.notify',
    category: 'action',
    label: 'Notify',
    configSchema: [
      { key: 'kind', label: 'Kind', type: 'select', options: [{ label: 'Error', value: 'error' }] },
      { key: 'message', label: 'Message', type: 'string' },
    ],
  }),
])

const node = (id: string, type: string, config: Record<string, unknown>, y = 0) => ({
  id,
  type,
  config,
  position: { x: 0, y },
})
const edge = (source: string, sourcePort: string, target: string) => ({
  id: `${source}-${sourcePort}-${target}`,
  kind: 'control',
  source,
  sourcePort,
  target,
  targetPort: 'trigger',
})
const graphOf = (nodes: unknown[], edges: unknown[], enabled = true) =>
  models.Graph.createFrom({ id: 'g', name: 'G', enabled, nodes, edges })

describe('describeCron', () => {
  it.each([
    ['0 4 * * 0', 'Sundays 04:00', 'Sundays at 04:00'],
    ['0 5 * * *', 'Daily 05:00', 'Daily at 05:00'],
    ['30 6 * * 1-5', 'Weekdays 06:30', 'Weekdays at 06:30'],
    ['0 9 * * 1,3', 'Mon, Wed 09:00', 'Mon, Wed at 09:00'],
    ['*/15 * * * *', 'Every 15 min', 'Every 15 min'],
    ['5 * * * *', 'Hourly at :05', 'Hourly at :05'],
  ])('reads %s', (expr, short, long) => {
    expect(describeCron(expr)).toEqual({ short, long })
  })

  it('shows an expression it does not understand as written', () => {
    expect(describeCron('0 4 1 * *').short).toBe('0 4 1 * *')
  })
})

describe('describeTrigger', () => {
  it('reads an interval in hours when it is a whole number of them', () => {
    const g = graphOf([node('t', 'trigger.interval', { intervalMinutes: 120 })], [])
    expect(describeTrigger(g, defMapOf([]))?.short).toBe('Every 2 h')
  })

  it('is null for a schedule with no trigger block', () => {
    expect(describeTrigger(graphOf([node('a', 'action.delay', {})], []), defs)).toBeNull()
  })
})

describe('scheduleChain', () => {
  const g = graphOf(
    [
      node('t', 'trigger.cron', { cron: '0 4 * * 0' }),
      node('a', 'action.command', { command: 'save-all' }, 10),
      node('d', 'action.delay', { seconds: 60 }, 20),
      node('n', 'action.notify', { kind: 'error', message: 'Restart failed' }, 30),
      node('orphan', 'action.delay', { seconds: 1 }, 40),
    ],
    [edge('t', 'onComplete', 'a'), edge('a', 'onComplete', 'd'), edge('a', 'onFailed', 'n')],
  )

  it('puts each block one column after the block that feeds it', () => {
    const columns = scheduleChain(g, defs)
    expect(columns.map((c) => c.map((s) => s.id))).toEqual([['t'], ['a'], ['d']])
  })

  it('titles the trigger by when it fires and detail by what a block says', () => {
    const [[when], [command], [delay]] = scheduleChain(g, defs)
    expect(when.title).toBe('Sundays 04:00')
    expect(when.detail).toBeNull()
    expect(command.detail).toBe('Save All')
    expect(delay.detail).toBe('60 seconds')
  })

  it('says that a restart stops the server', () => {
    const restart = graphOf(
      [node('t', 'trigger.cron', {}), node('a', 'action.command', { command: '__restart__' })],
      [edge('t', 'onComplete', 'a')],
    )
    expect(scheduleChain(restart, defs)[1][0].detail).toBe('Stops the server')
  })

  it('hangs a block reached only by a failure port under its step', () => {
    const [, [command]] = scheduleChain(g, defs)
    expect(command.branches).toEqual([
      { id: 'n', port: 'onFailed', title: 'Notify "Restart failed"' },
    ])
  })

  it('leaves out a block wired to nothing', () => {
    expect(chainLabels(g, defs)).toEqual(['Cron Schedule', 'Command', 'Delay'])
  })

  it('stops on a cycle', () => {
    const loop = graphOf(
      [node('t', 'trigger.cron', {}), node('a', 'action.delay', {}), node('b', 'action.delay', {})],
      [edge('t', 'onComplete', 'a'), edge('a', 'onComplete', 'b'), edge('b', 'onComplete', 'a')],
    )
    expect(() => scheduleChain(loop, defs)).not.toThrow()
  })
})

describe('upcoming', () => {
  const now = new Date(2026, 11, 5, 12, 0).getTime()
  const hours = (n: number) => now + n * 3_600_000
  const gs = [graphOf([], []), models.Graph.createFrom({ id: 'h', name: 'H', enabled: false })]

  it('keeps enabled schedules due within a day, soonest first', () => {
    const list = [
      models.Graph.createFrom({ id: 'a', name: 'A', enabled: true }),
      models.Graph.createFrom({ id: 'b', name: 'B', enabled: true }),
      models.Graph.createFrom({ id: 'c', name: 'C', enabled: true }),
      ...gs.slice(1),
    ]
    const out = upcoming(list, { a: hours(5), b: hours(2), c: hours(30), h: hours(1) }, now)
    expect(out.map((r) => r.graph.id)).toEqual(['b', 'a'])
  })
})

describe('times', () => {
  const now = new Date(2026, 11, 5, 12, 0).getTime()

  it('writes a run today as a clock time and a later one as a date', () => {
    expect(nextRunPhrase(new Date(2026, 11, 5, 23, 0).getTime(), now)).toBe('at 23:00')
    expect(nextRunPhrase(new Date(2026, 11, 7, 4, 0).getTime(), now)).toMatch(/^on 7 /)
  })

  it('adds the weekday to a run further off than a day', () => {
    expect(runTime(new Date(2026, 11, 5, 23, 0).getTime(), now)).toBe('23:00')
    expect(runTime(new Date(2026, 11, 7, 4, 0).getTime(), now)).toMatch(/^\w{3} 04:00$/)
  })

  it('writes a span the way the boards do', () => {
    expect(fmtSpan(48_000)).toBe('48 s')
    expect(fmtSpan(252_000)).toBe('4 min 12 s')
    expect(fmtSpan(3_900_000)).toBe('1 h 5 min')
  })
})

describe('run records', () => {
  const run = (id: string, graphId: string, status: string, downs: number[] = []) =>
    models.RunRecord.createFrom({
      id,
      graphId,
      status,
      nodes: downs.map((downtimeMs, i) => ({ nodeId: `n${i}`, downtimeMs })),
    })

  it('sums the downtime the blocks reported', () => {
    expect(downtimeOf(run('r', 'g', 'success', [1000, 2500, 0]))).toBe(3500)
  })

  it('takes the newest finished run of one schedule', () => {
    const runs = [
      run('skipped', 'g', 'skipped'),
      run('other', 'x', 'success'),
      run('mine', 'g', 'failed'),
      run('older', 'g', 'success'),
    ]
    expect(lastRunOf(runs, 'g')?.id).toBe('mine')
  })
})
