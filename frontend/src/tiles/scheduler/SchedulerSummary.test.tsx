import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { models } from '../../../wailsjs/go/models'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import type { TileShape } from '../../lib/tileShape'
import { SchedulerSummary } from './SchedulerSummary'

vi.mock('../../../wailsjs/go/main/App')

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

// jsdom has no layout, and FillList draws as many rows as its measured height holds.
vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)

const blockDefs = [
  models.BlockDef.createFrom({ id: 'trigger.interval', category: 'trigger', label: 'Interval' }),
  models.BlockDef.createFrom({ id: 'action.rcon', category: 'action', label: 'RCON Command' }),
]

function graph(id: string, name: string, enabled = true): models.Graph {
  return models.Graph.createFrom({
    id,
    name,
    enabled,
    nodes: [
      {
        id: 't',
        type: 'trigger.interval',
        config: { intervalMinutes: 30 },
        position: { x: 0, y: 0 },
      },
      { id: 'a', type: 'action.rcon', config: {}, position: { x: 1, y: 0 } },
    ],
    edges: [{ id: 'e', kind: 'control', source: 't', sourcePort: 'onComplete', target: 'a' }],
  })
}

const HOUR = 60 * 60 * 1000

function renderFace(
  shape: TileShape,
  graphs: models.Graph[],
  nextRuns: Record<string, number> = {},
  runs: models.RunRecord[] = [],
) {
  return render(
    <TileShapeContext.Provider value={shape}>
      <SchedulerSummary graphs={graphs} blockDefs={blockDefs} nextRuns={nextRuns} runs={runs} />
    </TileShapeContext.Provider>,
  )
}

describe('SchedulerSummary', () => {
  it('lists the runs of the next 24 hours, soonest first, on a Strip', () => {
    renderFace('strip', [graph('a', 'Later'), graph('b', 'Sooner'), graph('c', 'Next week')], {
      a: Date.now() + 5 * HOUR,
      b: Date.now() + 2 * HOUR,
      c: Date.now() + 40 * HOUR,
    })
    const names = screen.getAllByText(/^(Later|Sooner|Next week)$/).map((n) => n.textContent)
    expect(names).toEqual(['Sooner', 'Later'])
  })

  it('says when nothing is due on a Column', () => {
    renderFace('column', [graph('a', 'Later')], { a: Date.now() + 40 * HOUR })
    expect(screen.getByText('Nothing in the next 24 h')).toBeTruthy()
  })

  it('shows each enabled schedule with its block chain on a Card', () => {
    renderFace('card', [graph('a', 'Map message'), graph('b', 'Lag watch', false)], {
      a: Date.now() + 2 * HOUR,
    })
    expect(screen.getByText('Map message')).toBeTruthy()
    expect(screen.getByText('Interval')).toBeTruthy()
    expect(screen.getByText('RCON Command')).toBeTruthy()
    expect(screen.queryByText('Lag watch')).toBeNull()
  })

  it('lists a disabled schedule as Off on a Wide tile', () => {
    renderFace('wide', [graph('a', 'Map message'), graph('b', 'Lag watch', false)])
    expect(screen.getByText('Lag watch')).toBeTruthy()
    expect(screen.getByText('Off')).toBeTruthy()
  })

  it("reads the newest run's downtime from its own record", () => {
    const run = models.RunRecord.createFrom({
      id: 'r',
      graphId: 'a',
      status: 'success',
      startedAt: 1,
      finishedAt: 2,
      nodes: [{ nodeId: 'a', downtimeMs: 48_000 }],
    })
    renderFace('card', [graph('a', 'Auto restart')], { a: Date.now() + HOUR }, [run])
    expect(screen.getByText('Down 48 s')).toBeTruthy()
  })

  it('says so when there are no schedules', () => {
    renderFace('card', [])
    expect(screen.getByText('No schedules')).toBeTruthy()
  })
})
