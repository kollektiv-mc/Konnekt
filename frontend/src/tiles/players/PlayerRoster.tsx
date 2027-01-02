import { useEffect, useState } from 'react'
import {
  BanIP,
  BanPlayer,
  GetPlayerAccess,
  PardonIP,
  PardonPlayer,
  SetPlayerWhitelisted,
  SetWhitelistEnabled,
} from '../../../wailsjs/go/main/App'
import type { Player, PlayerAccess } from '../../types'
import { useServerStore } from '../../stores/useServerStore'
import { FadeText } from '../../components/ui/FadeText'
import { Inspector } from '../../components/ui/Inspector'
import { Page, Panel, PanelBar } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { TextInput } from '../../components/ui/TextInput'
import { SwitchState, Toggle } from '../../components/ui/Toggle'
import { Button } from '../../components/ui/Button'
import { relativeMs } from '../../lib/format'
import { readOr } from '../../lib/ipc'
import { AddRow } from './AddRow'
import { change } from './moderation'
import { PlayerAvatar } from './PlayerAvatar'
import { PlayerDetail } from './PlayerDetail'

interface Props {
  players: Player[]
  /** False once a roster fetch has failed, see usePlayers. */
  reachable: boolean
  serverId: string
  onMutated: () => void
}

type SortKey = 'name' | 'opLevel' | 'status'
type ListKey = 'all' | 'online' | 'whitelist' | 'banned'

const LISTS: { value: ListKey; label: string; empty: string; has: (p: Player) => boolean }[] = [
  { value: 'all', label: 'All', empty: 'No players yet', has: () => true },
  { value: 'online', label: 'Online', empty: 'No players online', has: (p) => p.online },
  { value: 'banned', label: 'Banned', empty: 'No bans', has: (p) => p.banned },
  {
    value: 'whitelist',
    label: 'Whitelist',
    empty: 'No whitelisted players',
    has: (p) => p.whitelisted,
  },
]

const LIST_OPTIONS = LISTS.map(({ value, label }) => ({ value, label }))

const SORTS: Record<SortKey, (a: Player, b: Player) => number> = {
  name: () => 0,
  opLevel: (a, b) => b.opLevel - a.opLevel,
  status: (a, b) => Number(b.online) - Number(a.online) || b.lastOnline - a.lastOnline,
}

const NO_ACCESS: PlayerAccess = { whitelistOn: false, ipBans: [], roles: [] }

// A phone keeps the avatar, the name and the status.
const COLUMNS =
  'grid-cols-[28px_minmax(0,1fr)_80px_170px] phone:grid-cols-[28px_minmax(0,1fr)_auto]'
const ROLE_COLUMNS =
  'grid-cols-[28px_minmax(0,1fr)_120px_80px_170px] phone:grid-cols-[28px_minmax(0,1fr)_auto]'

// The ban list has its own: a role, a level or a status says nothing about an
// address, and every row here has a reason and a way off the list.
const BAN_COLUMNS =
  'grid-cols-[28px_minmax(0,1fr)_minmax(0,2fr)] phone:grid-cols-[28px_minmax(0,1fr)_minmax(0,1fr)]'

/** An address rather than a name: a name has no colon, and a dot only in front. */
const isAddress = (text: string) => /:|\d\./.test(text)

function statusOf(p: Player): string {
  if (p.online) return 'Online'
  return p.lastOnline ? `Last seen ${relativeMs(p.lastOnline)}` : 'Never joined'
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

/** A banned player, or a banned address, which has nothing to select. */
function BanRow({
  player,
  name,
  reason,
  selected = false,
  disabled,
  onSelect,
  onPardon,
}: {
  player?: Player
  name: string
  reason: string
  selected?: boolean
  disabled: boolean
  onSelect?: () => void
  onPardon: () => void
}) {
  const cells = (
    <>
      {player ? <PlayerAvatar player={player} size={28} /> : <span />}
      <span className="min-w-0 font-medium">
        <FadeText copy={player ? undefined : name}>{name}</FadeText>
      </span>
      <span className="text-text-secondary min-w-0">
        <FadeText>{reason}</FadeText>
      </span>
    </>
  )
  const grid = `grid min-w-0 flex-1 items-center gap-3 ${BAN_COLUMNS}`

  return (
    <div
      className={`relative flex min-h-13 shrink-0 items-center gap-3 px-3 ${
        onSelect ? 'hover:bg-hover' : ''
      } ${selected ? 'bg-hover' : ''}`}
    >
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          aria-pressed={selected}
          className={`row-button cursor-pointer bg-transparent p-0 text-left ${grid}`}
        >
          {cells}
        </button>
      ) : (
        <div className={grid}>{cells}</div>
      )}
      <span className="relative flex w-18 justify-end">
        <Button disabled={disabled} onClick={onPardon}>
          Pardon
        </Button>
      </span>
    </div>
  )
}

/** The roster and the inspector of the selected player: the maximized Players page. */
export function PlayerRoster({ players, reachable, serverId, onMutated }: Props) {
  const [list, setList] = useState<ListKey>('all')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('status')
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [access, setAccess] = useState<PlayerAccess>(NO_ACCESS)
  const [switching, setSwitching] = useState(false)
  const maxPlayers = useServerStore((s) => s.status.maxPlayers)
  // The server makes every change itself, so a stopped one offers none.
  const running = useServerStore((s) => s.status.running)

  // Read again with every roster refresh, which is what follows a change.
  useEffect(() => {
    let live = true
    readOr(() => GetPlayerAccess(serverId), null).then((a) => {
      if (live && a) setAccess(a)
    })
    return () => {
      live = false
    }
  }, [serverId, players])

  const current = LISTS.find((l) => l.value === list) ?? LISTS[0]
  const visible = players
    .filter((p) => current.has(p) && p.name.toLowerCase().includes(search.toLowerCase()))
    .sort(
      (a, b) => SORTS[list === 'banned' ? 'name' : sortBy](a, b) || a.name.localeCompare(b.name),
    )
  const ipBans = list === 'banned' ? access.ipBans.filter((b) => b.ip.includes(search)) : []
  // Kept when a change takes the player off the list, or the next click on the
  // same control would land on whoever moved up.
  const selected = players.find((p) => p.name === selectedName) ?? visible[0] ?? null

  const columns = access.roles.length > 0 ? ROLE_COLUMNS : COLUMNS

  const run = async (failure: string, call: () => Promise<void>) => {
    const done = await change(failure, call)
    onMutated()
    return done
  }

  const select = (name: string) => {
    setSelectedName(name)
    setDetailOpen(true)
  }

  const empty = search ? 'No matches' : reachable ? current.empty : 'Server unreachable'

  return (
    <Page>
      <Panel className="@container flex-1 pb-2">
        <PanelBar title="Players">
          <span
            className={`text-text-muted phone:order-last phone:mr-0 phone:ml-auto mr-2 hidden whitespace-nowrap @4xl:block ${
              list === 'whitelist' ? '' : 'phone:block'
            }`}
          >
            {running
              ? `${players.filter((p) => p.online).length} of ${maxPlayers} online`
              : 'Server offline'}
          </span>
          <Segmented options={LIST_OPTIONS} value={list} onChange={setList} label="Players" />
          {list === 'whitelist' && (
            <span className="text-text-secondary flex shrink-0 items-center gap-2">
              <Toggle
                label="Whitelist"
                checked={access.whitelistOn}
                disabled={!running || switching}
                onChange={async (on) => {
                  setSwitching(true)
                  await run('Whitelist change failed', () => SetWhitelistEnabled(serverId, on))
                  setSwitching(false)
                }}
              />
              <SwitchState on={access.whitelistOn} />
            </span>
          )}
          {/* On a phone, a row of its own above the tabs. */}
          <div className="phone:order-first phone:h-11 phone:w-full phone:flex-none flex min-w-0 flex-1 justify-end gap-2">
            {list === 'whitelist' && (
              <AddRow
                key="whitelist"
                label="Player name"
                action="Add"
                disabled={!running}
                onAdd={(name) =>
                  run('Whitelist change failed', () => SetPlayerWhitelisted(serverId, name, true))
                }
              />
            )}
            {list === 'banned' && (
              <AddRow
                key="banned"
                label="Player name or IP"
                action="Ban"
                disabled={!running}
                onAdd={(who) =>
                  run('Ban failed', () =>
                    isAddress(who) ? BanIP(serverId, who, '') : BanPlayer(serverId, who, ''),
                  )
                }
              />
            )}
            <TextInput
              label="Search players"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="phone:order-first phone:flex-1 w-28 py-1.5! @5xl:w-66"
            />
          </div>
        </PanelBar>

        {list === 'banned' ? (
          <div className="text-text-muted flex shrink-0 items-center gap-3 px-3 py-1">
            <div className={`grid min-w-0 flex-1 gap-3 ${BAN_COLUMNS}`}>
              <span />
              <span>Name</span>
              <span>Reason</span>
            </div>
            <span className="w-18" />
          </div>
        ) : (
          <div className={`text-text-muted grid shrink-0 items-center gap-3 px-3 py-1 ${columns}`}>
            <span />
            <SortHead label="Name" active={sortBy === 'name'} onClick={() => setSortBy('name')} />
            {access.roles.length > 0 && <span className="phone:hidden">Role</span>}
            <span className="phone:hidden">
              <SortHead
                label="OP level"
                active={sortBy === 'opLevel'}
                onClick={() => setSortBy('opLevel')}
              />
            </span>
            <SortHead
              label="Status"
              active={sortBy === 'status'}
              onClick={() => setSortBy('status')}
            />
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {visible.length + ipBans.length === 0 && (
            <p className="text-text-muted m-0 flex flex-1 items-center justify-center">{empty}</p>
          )}
          {visible.map((p) =>
            list === 'banned' ? (
              <BanRow
                key={p.name}
                player={p}
                name={p.name}
                reason={p.banReason}
                selected={p === selected}
                disabled={!running}
                onSelect={() => select(p.name)}
                onPardon={() => run('Pardon failed', () => PardonPlayer(serverId, p.name))}
              />
            ) : (
              <button
                key={p.name}
                type="button"
                onClick={() => select(p.name)}
                aria-pressed={p === selected}
                className={`hover:bg-hover grid shrink-0 cursor-pointer items-center gap-3 p-3 text-left ${columns} ${
                  p === selected ? 'bg-hover' : ''
                }`}
              >
                <PlayerAvatar player={p} size={28} />
                <span className="font-medium">
                  <FadeText>{p.name}</FadeText>
                </span>
                {access.roles.length > 0 && (
                  <span className="text-text-secondary phone:hidden min-w-0">
                    <FadeText>{p.roleName}</FadeText>
                  </span>
                )}
                <span className="text-text-secondary phone:hidden">{p.opLevel}</span>
                <span className={p.banned ? 'text-danger' : 'text-text-secondary'}>
                  {p.banned ? 'Banned' : statusOf(p)}
                </span>
              </button>
            ),
          )}
          {ipBans.map((b) => (
            <BanRow
              key={b.ip}
              name={b.ip}
              reason={b.reason}
              disabled={!running}
              onPardon={() => run('Pardon failed', () => PardonIP(serverId, b.ip))}
            />
          ))}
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
          <PlayerDetail
            player={selected}
            roles={access.roles}
            serverId={serverId}
            onMutated={() => {
              setSelectedName(selected.name)
              onMutated()
            }}
          />
        ) : (
          <p className="text-text-muted m-0">No player selected</p>
        )}
      </Inspector>
    </Page>
  )
}
