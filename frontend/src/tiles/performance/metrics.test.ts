import { describe, it, expect } from 'vitest'
import { buildMetrics } from './metrics'
import type { StatsSnapshot } from './usePerformanceHistory'

const sample = (over: Partial<StatsSnapshot> = {}): StatsSnapshot =>
  ({
    timestamp: 1_700_000_000_000,
    tps: 19.8,
    ramUsedMB: 4403,
    ramTotalMB: 6144,
    cpuPercent: 31.2,
    players: 5,
    ...over,
  }) as StatsSnapshot

function metrics(
  over: { running?: boolean; reachable?: boolean; maxPlayers?: number } = {},
  latest = sample(),
) {
  return buildMetrics({
    samples: [latest],
    latest,
    running: true,
    reachable: true,
    maxPlayers: 20,
    ...over,
  })
}

describe('buildMetrics', () => {
  it('reads the figures and the words a running server shows', () => {
    const [tps, cpu, memory, players] = metrics()
    expect(tps.figure).toBe('19.8')
    expect(tps.assessment.word).toBe('Normal')
    expect(cpu.figure).toBe('31%')
    expect(memory.figure).toBe('4.3 of 6.0 GB')
    expect(memory.short).toBe('4.3 GB')
    expect(players.figure).toBe('5 of 20')
    expect(players.assessment.word).toBe('Normal')
  })

  it('names and colours a reading outside its normal range', () => {
    const read = (over: Partial<StatsSnapshot>) =>
      metrics({}, sample(over)).map((m) => m.assessment)
    expect(read({ tps: 17.9 })[0]).toEqual({ word: 'Low', tone: 'text-warning' })
    expect(read({ tps: 13.9 })[0]).toEqual({ word: 'Low', tone: 'text-danger' })
    expect(read({ cpuPercent: 80 })[1].word).toBe('High')
    expect(read({ ramUsedMB: 6000 })[2].word).toBe('High')
    expect(read({ players: 20 })[3].word).toBe('Full')
  })

  it('shows dashes and the reason once the server is not running', () => {
    expect(metrics({ running: false })[0]).toMatchObject({
      figure: '—',
      assessment: { word: 'Offline' },
    })
    expect(metrics({ reachable: false })[1].assessment.word).toBe('Unreachable')
  })

  it('leaves the TPS word out while TPS is not measured', () => {
    expect(metrics({}, sample({ tps: -1 }))[0]).toMatchObject({
      figure: '—',
      assessment: { word: '' },
    })
  })

  it('leaves the player word out before the server reports its slots', () => {
    const players = metrics({ maxPlayers: 0 })[3]
    expect(players.figure).toBe('5')
    expect(players.assessment.word).toBe('')
  })

  it('breaks the TPS line where the sample has no reading', () => {
    const [tps] = buildMetrics({
      samples: [sample({ tps: -1 })],
      latest: undefined,
      running: true,
      reachable: true,
      maxPlayers: 20,
    })
    expect(tps.chart.data[0].value).toBeNull()
  })
})
