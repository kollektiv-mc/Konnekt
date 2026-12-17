import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import * as App from '../../../wailsjs/go/main/App'
import { useServerStore } from '../../stores/useServerStore'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import type { TileShape } from '../../lib/tileShape'
import type { ServerStatus } from '../../types'
import { Vitals } from './Vitals'

vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../../wailsjs/runtime/runtime')

const ONLINE: ServerStatus = {
  running: true,
  state: 'running',
  uptime: '2h 14m 0s',
  players: 4,
  maxPlayers: 20,
  tps: 19.8,
  ramUsed: 4403,
  ramTotal: 6144,
}

const SAMPLE = {
  timestamp: Date.now(),
  tps: 19.8,
  ramUsedMB: 4403,
  ramTotalMB: 6144,
  cpuPercent: 31,
  players: 4,
}

// A figure's digits sit in their own spans, so its value is matched on the span that holds all of it.
const figure = (value: string) => (_: string, el: Element | null) =>
  el?.tagName === 'SPAN' && el.textContent === value && el.className.includes('font-semibold')

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup
// afterEach and a previous test's DOM would still be mounted.
afterEach(cleanup)

function face(shape: TileShape) {
  return render(
    <TileShapeContext.Provider value={shape}>
      <Vitals serverId="srv1" />
    </TileShapeContext.Provider>,
  )
}

describe('Vitals face', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(App.GetStatsHistory).mockResolvedValue([SAMPLE] as never)
    useServerStore.setState({ status: ONLINE, reachable: true })
  })

  it('card: three figures and the memory bar with its total', async () => {
    face('card')
    expect(await screen.findByText(figure('31%'))).toBeTruthy()
    expect(screen.getByText(figure('19.8'))).toBeTruthy()
    expect(screen.getByText('4.3 of 6.0 GB')).toBeTruthy()
    expect(screen.queryByText('Performance')).toBeNull()
  })

  it('strip: the memory as one figure, with no bar', async () => {
    face('strip')
    expect(await screen.findByText(figure('4.3 GB'))).toBeTruthy()
    expect(screen.queryByText('4.3 of 6.0 GB')).toBeNull()
  })

  it('tall: adds the chart heading to the card', async () => {
    face('tall')
    expect(await screen.findByText('Performance')).toBeTruthy()
    expect(screen.getByText('Next run')).toBeTruthy()
  })

  it('shows dashes for what a stopped server cannot report', () => {
    useServerStore.setState({ status: { ...ONLINE, running: false, state: 'offline' } })
    face('card')
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2)
  })
})
