import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import * as App from '../../../wailsjs/go/main/App'
import { useNotificationsStore } from '../../stores/useNotificationsStore'
import { useServerStore } from '../../stores/useServerStore'
import { PlayerRoster } from './PlayerRoster'
import type { Player } from '../../types'
import { useIsPhone } from '../../hooks/useIsPhone'

vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../hooks/useIsPhone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../hooks/useIsPhone')>()),
  useIsPhone: vi.fn(() => false),
}))

function setRunning(running: boolean) {
  const { status, setStatus } = useServerStore.getState()
  setStatus({ ...status, running })
}

beforeEach(() => {
  vi.stubGlobal('go', {}) // A bridge, so that changes reach the mocked bindings.
  setRunning(true)
  vi.mocked(App.GetPlayerAccess).mockResolvedValue({
    whitelistOn: true,
    ipBans: [{ ip: '203.0.113.7', reason: 'Join spam' }],
    roles: [
      { id: 'admin', name: 'Admin' },
      { id: 'visitor', name: 'Visitor' },
    ],
  } as never)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  useNotificationsStore.getState().dismissAllToasts()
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
    role: '',
    roleName: '',
    sessions: [],
    ...over,
  }
}

const roster = [
  player('Snadrochka', { opLevel: 4, whitelisted: true }),
  player('frogipogi'),
  player('Matzzz__', { opLevel: 3 }),
  player('ceramichello', { online: false, banned: true, banReason: 'Griefing' }),
  player('crocodealer420', { online: false, lastOnline: Date.now(), whitelisted: true }),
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
  it('starts on every known player, the ones online first', () => {
    renderRoster()
    const heads = screen.getAllByRole('button', { name: /Online|Last seen|Banned$/ })
    expect(heads.map((b) => b.textContent?.slice(0, 6))).toEqual([
      'frogip',
      'Matzzz',
      'Snadro',
      'crocod',
      'cerami',
    ])
  })

  it('lists only online players on the Online tab', () => {
    renderRoster()
    fireEvent.click(screen.getByRole('tab', { name: 'Online' }))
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
    expect(screen.getAllByText('crocodealer420').length).toBeGreaterThan(0)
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

  it('adds a typed name to the whitelist', async () => {
    vi.mocked(App.SetPlayerWhitelisted).mockResolvedValue()
    renderRoster()
    fireEvent.click(screen.getByRole('tab', { name: 'Whitelist' }))
    const field = screen.getByLabelText<HTMLInputElement>('Player name')
    fireEvent.change(field, { target: { value: ' Matzzz__ ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(field.value).toBe(''))
    expect(App.SetPlayerWhitelisted).toHaveBeenCalledWith('srv1', 'Matzzz__', true)
  })

  it('keeps the player a change takes off the list', async () => {
    vi.mocked(App.SetPlayerWhitelisted).mockResolvedValue()
    const { rerender } = renderRoster()
    fireEvent.click(screen.getByRole('tab', { name: 'Whitelist' }))
    const shown = () => screen.getByRole('heading', { level: 2 }).textContent
    expect(shown()).toBe('Snadrochka')
    fireEvent.click(screen.getByRole('switch', { name: 'Whitelisted' }))
    await waitFor(() => expect(App.SetPlayerWhitelisted).toHaveBeenCalled())
    const after = roster.map((p) => (p.name === 'Snadrochka' ? { ...p, whitelisted: false } : p))
    rerender(<PlayerRoster players={after} reachable serverId="srv1" onMutated={() => {}} />)
    expect(shown()).toBe('Snadrochka')
  })

  it.each([
    ['.Bedrock_1', 'BanPlayer'],
    ['198.51.100.7', 'BanIP'],
    ['2001:db8::1', 'BanIP'],
  ] as const)('bans %s with %s', async (who, method) => {
    vi.mocked(App[method]).mockResolvedValue()
    renderRoster()
    fireEvent.click(screen.getByRole('tab', { name: 'Banned' }))
    fireEvent.change(screen.getByLabelText('Player name or IP'), { target: { value: who } })
    fireEvent.submit(screen.getByLabelText('Player name or IP'))
    await waitFor(() => expect(App[method]).toHaveBeenCalledWith('srv1', who, ''))
  })

  it('pardons an address or a player from the ban list', async () => {
    vi.mocked(App.PardonIP).mockResolvedValue()
    vi.mocked(App.PardonPlayer).mockResolvedValue()
    renderRoster()
    fireEvent.click(screen.getByRole('tab', { name: 'Banned' }))
    await screen.findByText('203.0.113.7')
    const [onPlayer, onAddress] = screen.getAllByRole('button', { name: 'Pardon' })
    fireEvent.click(onAddress)
    await waitFor(() => expect(App.PardonIP).toHaveBeenCalledWith('srv1', '203.0.113.7'))
    fireEvent.click(onPlayer)
    await waitFor(() => expect(App.PardonPlayer).toHaveBeenCalledWith('srv1', 'ceramichello'))
  })

  it('gives a role from the ones the server has', async () => {
    vi.mocked(App.SetPlayerRole).mockResolvedValue()
    renderRoster()
    fireEvent.click(await screen.findByRole('combobox', { name: 'Role' }))
    fireEvent.click(screen.getByRole('option', { name: 'Admin' }))
    await waitFor(() =>
      expect(App.SetPlayerRole).toHaveBeenCalledWith('srv1', 'frogipogi', 'admin'),
    )
  })

  // It used to go to the browser console alone, so the click looked dead.
  it('says why the server refused a change', async () => {
    vi.mocked(App.SetPlayerOp).mockRejectedValue('That player does not exist')
    renderRoster()
    fireEvent.click(screen.getByRole('switch', { name: 'OP' }))
    await waitFor(() =>
      expect(useNotificationsStore.getState().toasts).toMatchObject([
        { title: 'OP change failed', text: 'That player does not exist' },
      ]),
    )
  })

  it('offers no changes while the server is stopped', () => {
    setRunning(false)
    renderRoster()
    expect(screen.getByText('Server offline')).toBeTruthy()
    expect(screen.getByRole<HTMLButtonElement>('switch', { name: 'OP' }).disabled).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Ban' }).disabled).toBe(true)
  })
})
