import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { PlayerRoster } from './PlayerRoster'
import type { Player } from '../../types'
import { useIsPhone } from '../../hooks/useIsPhone'

vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../hooks/useIsPhone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../hooks/useIsPhone')>()),
  useIsPhone: vi.fn(() => false),
}))

afterEach(() => {
  cleanup()
  vi.mocked(useIsPhone).mockReturnValue(false)
})

function player(name: string, over: Partial<Player> = {}): Player {
  return {
    name,
    uuid: `uuid-${name}`,
    online: true,
    ip: '',
    lastOnline: 0,
    opLevel: 0,
    whitelisted: false,
    banned: false,
    banReason: '',
    primaryGroup: '',
    groups: [],
    ...over,
  } as Player
}

const roster = [
  player('Snadrochka', { opLevel: 4, whitelisted: true }),
  player('frogipogi'),
  player('Matzzz__', { opLevel: 3 }),
  player('ceramichello', { online: false, banned: true, banReason: 'Griefing' }),
]

function renderRoster() {
  return render(<PlayerRoster players={roster} reachable serverId="srv1" onMutated={() => {}} />)
}

function names(): string[] {
  return screen
    .getAllByRole('button')
    .map((b) => b.textContent ?? '')
    .filter((t) => t.endsWith('Online'))
}

describe('PlayerRoster', () => {
  it('lists only online players on the Online tab', () => {
    renderRoster()
    expect(screen.queryByText('ceramichello')).toBeNull()
    expect(screen.getByText('3 of 20 online')).toBeTruthy()
  })

  it('shows flagged players on the Whitelist and Banned tabs', () => {
    renderRoster()
    fireEvent.click(screen.getByRole('tab', { name: 'Banned' }))
    expect(screen.getAllByText('ceramichello').length).toBeGreaterThan(0)
    expect(screen.queryByText('frogipogi')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Whitelist' }))
    expect(screen.getAllByText('Snadrochka').length).toBeGreaterThan(0)
  })

  it('filters by the search text', () => {
    renderRoster()
    fireEvent.change(screen.getByLabelText('Search players'), { target: { value: 'matz' } })
    expect(screen.queryByText('frogipogi')).toBeNull()
    fireEvent.change(screen.getByLabelText('Search players'), { target: { value: 'zzzz' } })
    expect(screen.getByText('No matches')).toBeTruthy()
  })

  it('sorts by OP level, highest first, from the column head', () => {
    renderRoster()
    fireEvent.click(screen.getByRole('button', { name: 'OP level' }))
    expect(names().map((t) => t.slice(0, 6))).toEqual(['Snadro', 'Matzzz', 'frogip'])
  })

  // Its Kick and Ban would otherwise act on whoever the list falls back to.
  it("closes a phone's player page when the player leaves", () => {
    vi.mocked(useIsPhone).mockReturnValue(true)
    const { rerender } = renderRoster()
    const page = () => screen.getByRole('complementary', { hidden: true })
    expect(page().hasAttribute('inert')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: /Matzzz__/ }))
    expect(page().hasAttribute('inert')).toBe(false)

    const left = roster.filter((p) => p.name !== 'Matzzz__')
    rerender(<PlayerRoster players={left} reachable serverId="srv1" onMutated={() => {}} />)
    expect(page().hasAttribute('inert')).toBe(true)
  })

  it('shows the inspector of the clicked player', () => {
    renderRoster()
    fireEvent.click(screen.getByRole('button', { name: /Matzzz__/ }))
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Matzzz__')
  })

  it('asks for confirmation before a kick', () => {
    renderRoster()
    fireEvent.click(screen.getByRole('button', { name: 'Kick' }))
    expect(screen.getByRole('button', { name: 'Confirm kick' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Kick' })).toBeTruthy()
  })
})
