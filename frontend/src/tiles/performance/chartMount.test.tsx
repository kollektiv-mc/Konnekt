import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import * as App from '../../../wailsjs/go/main/App'
import { PerformanceTile } from '.'
import { PerformanceSummary } from './PerformanceSummary'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import type { TileShape } from '../../lib/tileShape'

// #285: the page mounted its lazy chart only once `GetStatsHistory` had
// resolved with a series to draw, so recharts' first render landed wherever
// that round trip did. It now mounts the charts on page mount with whatever
// series there is, empty included, and the top row says why they are empty.
// The faces draw plain SVG and never load the chunk.
//
// `./charts` is stubbed because jsdom has no layout: recharts' responsive
// container measures zero and renders nothing, so asserting on its SVG would
// say nothing about whether the chart was mounted. The stub records the series
// it was handed instead.
vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../../wailsjs/runtime/runtime')
vi.mock('./charts', () => ({
  MetricChart: ({ data }: { data: unknown[] }) => (
    <div data-testid="chart" data-points={data.length} />
  ),
}))

beforeEach(() => {
  // The history IPC never resolves: the charts have to be there without it.
  vi.mocked(App.GetStatsHistory).mockReturnValue(new Promise(() => {}))
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const at = (i: number) => ({
  timestamp: 1_700_000_000_000 + i * 10_000,
  tps: 20,
  ramUsedMB: 1024,
  ramTotalMB: 4096,
  cpuPercent: 10,
  players: 0,
})

function face(shape: TileShape, history = [at(0), at(1), at(2)]) {
  return render(
    <TileShapeContext.Provider value={shape}>
      <PerformanceSummary history={history} />
    </TileShapeContext.Provider>,
  )
}

describe('Performance chart mount', () => {
  it('mounts all four page charts on an empty series, under the notice', async () => {
    render(<PerformanceTile serverId="srv1" maximized />)

    const charts = await screen.findAllByTestId('chart')
    expect(charts).toHaveLength(4)
    expect(charts[0].getAttribute('data-points')).toBe('0')
    expect(screen.getByText('Start the server to record data')).toBeTruthy()
  })

  it('says there is nothing to draw on a face with no samples', () => {
    face('card', [])

    expect(screen.getByText('No data yet')).toBeTruthy()
    expect(screen.queryByTestId('chart')).toBeNull()
  })

  it('draws the face from plain SVG, without the chart chunk', () => {
    const { container } = face('card')

    expect(container.querySelectorAll('polyline')).toHaveLength(2)
    expect(screen.queryByTestId('chart')).toBeNull()
    expect(screen.queryByText('No data yet')).toBeNull()
  })
})
