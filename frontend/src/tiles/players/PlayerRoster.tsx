import { useState } from 'react'
import type { Player } from '../../types'
import { useServerStore } from '../../stores/useServerStore'
import { FadeText } from '../../components/ui/FadeText'
import { Inspector } from '../../components/ui/Inspector'
import { Page, Panel, PanelBar } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { TextInput } from '../../components/ui/TextInput'
import { relativeMs } from '../../lib/format'
import { PlayerAvatar } from './PlayerAvatar'
import { PlayerDetail } from './PlayerDetail'

interface Props {
  players: Player[]
  /** False once a roster fetch has failed, see usePlayers. */
  reachable: boolean
  serverId: string
  onMutated: () => void
}

type SortKey = 'name' | 'opLevel'
type ListKey = 'online' | 'whitelist' | 'banned'

// shortcut: the roster the backend returns holds the players on the server
// now, so Whitelist and Banned list the flagged ones among them. A list of
// everyone in whitelist.json or banned-players.json needs a Go method, when
// the owner asks for it.
const LISTS: { value: ListKey; label: string; empty: string; has: (p: Player) => boolean }[] = [
  { value: 'online', label: 'Online', empty: 'No players online', has: (p) => p.online },
  {
    value: 'whitelist',
    label: 'Whitelist',
    empty: 'No whitelisted players',
    has: (p) => p.whitelisted,
  },
  { value: 'banned', label: 'Banned', empty: 'No banned players', has: (p) => p.banned },
]

const LIST_OPTIONS = LISTS.map(({ value, label }) => ({ value, label }))

// A phone keeps the avatar, the name and the status.
const COLUMNS =
  'grid-cols-[28px_minmax(0,1fr)_120px_80px_170px] phone:grid-cols-[28px_minmax(0,1fr)_auto]'

function statusOf(p: Player): string {
  if (p.online) return 'Online'
  return p.lastOnline ? `Last seen ${relativeMs(p.lastOnline)}` : 'Offline'
}

function SortHead({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`duration-fast cursor-pointer bg-transparent p-0 text-left transition-colors ${
        active ? 'text-text-secondary' : 'text-text-muted hover:text-text-secondary'
      }`}
    >
      {label}
    </button>
  )
}

/** The roster and the inspector of the selected player: the maximized Players page. */
export function PlayerRoster({ players, reachable, serverId, onMutated }: Props) {
  const [list, setList] = useState<ListKey>('online')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('name')
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const maxPlayers = useServerStore((s) => s.status.maxPlayers)

  const current = LISTS.find((l) => l.value === list) ?? LISTS[0]
  const visible = players
    .filter((p) => current.has(p) && p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sortBy === 'opLevel') return b.opLevel - a.opLevel || a.name.localeCompare(b.name)
      return a.name.localeCompare(b.name)
    })
  const selected = visible.find((p) => p.name === selectedName) ?? visible[0] ?? null

  const empty = search ? 'No matches' : reachable ? current.empty : 'Server unreachable'

  return (
    <Page>
      <Panel className="flex-1 pb-2">
        <PanelBar title="Players">
          <span className="text-text-muted phone:mr-0 phone:flex-1 mr-2">
            {players.filter((p) => p.online).length} of {maxPlayers} online
          </span>
          <Segmented options={LIST_OPTIONS} value={list} onChange={setList} label="Players" />
          <TextInput
            label="Search players"
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="phone:order-first phone:ml-0 phone:w-full ml-auto w-66 py-1.5!"
          />
        </PanelBar>

        <div className={`text-text-muted grid shrink-0 items-center gap-3 px-3 py-1 ${COLUMNS}`}>
          <span />
          <SortHead label="Name" active={sortBy === 'name'} onClick={() => setSortBy('name')} />
          <span className="phone:hidden">Group</span>
          <span className="phone:hidden">
            <SortHead
              label="OP level"
              active={sortBy === 'opLevel'}
              onClick={() => setSortBy('opLevel')}
            />
          </span>
          <span>Status</span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {visible.length === 0 ? (
            <p className="text-text-muted m-0 flex flex-1 items-center justify-center">{empty}</p>
          ) : (
            visible.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  setSelectedName(p.name)
                  setDetailOpen(true)
                }}
                aria-pressed={p === selected}
                className={`hover:bg-hover grid shrink-0 cursor-pointer items-center gap-3 p-3 text-left ${COLUMNS} ${
                  p === selected ? 'bg-hover' : ''
                }`}
              >
                <PlayerAvatar player={p} size={28} />
                <span className="font-medium">
                  <FadeText>{p.name}</FadeText>
                </span>
                <span className="text-text-secondary phone:hidden min-w-0">
                  <FadeText>{p.primaryGroup}</FadeText>
                </span>
                <span className="text-text-secondary phone:hidden">{p.opLevel}</span>
                <span className={p.banned ? 'text-danger' : 'text-text-secondary'}>
                  {p.banned ? 'Banned' : statusOf(p)}
                </span>
              </button>
            ))
          )}
        </div>
      </Panel>

      <Inspector
        detail={{
          open: detailOpen && selected?.name === selectedName,
          label: selected?.name ?? 'Player',
          onBack: () => setDetailOpen(false),
        }}
      >
        {selected ? (
          <PlayerDetail player={selected} serverId={serverId} onMutated={onMutated} />
        ) : (
          <p className="text-text-muted m-0">No player selected</p>
        )}
      </Inspector>
    </Page>
  )
}
