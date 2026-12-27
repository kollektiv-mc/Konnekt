import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  GetPlayerDetail,
  PardonPlayer,
  SetPlayerOp,
  SetPlayerRole,
  SetPlayerWhitelisted,
} from '../../../wailsjs/go/main/App'
import type { Player, PlayerRole, PlayerSession } from '../../types'
import { Button } from '../../components/ui/Button'
import { Combobox } from '../../components/ui/Combobox'
import {
  Field,
  Fields,
  GroupHeading,
  InspectorActions,
  InspectorTitle,
} from '../../components/ui/Inspector'
import { TextInput } from '../../components/ui/TextInput'
import { FormField } from '../../components/ui/FormField'
import { Toggle } from '../../components/ui/Toggle'
import { useServerStore } from '../../stores/useServerStore'
import { readOr } from '../../lib/ipc'
import { fmtDate, fmtPlayed } from '../../lib/format'
import { PlayerAvatar } from './PlayerAvatar'
import { change, moderate } from './moderation'
import type { ModerationAction } from './moderation'

interface Props {
  player: Player
  /** The roles there are to give; empty on a server without them. */
  roles: PlayerRole[]
  serverId: string
  /**
   * Refresh the roster after a mutation. A kick also produces a player:left
   * the roster hook already listens for, but banning an offline player and
   * pardoning only rewrite banned-players.json: no event covers those.
   */
  onMutated: () => void
}

/** A label and a control, on the columns of `Fields`, which clips what it holds. */
function ControlRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="phone:min-h-11 grid min-h-8 grid-cols-[96px_minmax(0,1fr)] items-center gap-x-3">
      <span className="text-text-muted">{label}</span>
      {children}
    </div>
  )
}

/** What the Players inspector shows for one player, and what can be changed about them. */
export function PlayerDetail({ player, roles, serverId, onMutated }: Props) {
  const [history, setHistory] = useState<{ name: string; sessions: PlayerSession[] } | null>(null)
  const [pending, setPending] = useState<ModerationAction | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const reasonRef = useRef<HTMLInputElement>(null)
  // The server makes every change itself, so a stopped one offers none.
  const running = useServerStore((s) => s.status.running)
  const locked = !running || busy
  const sessions = history?.name === player.name ? history.sessions : []

  // Read on selection and on every roster refresh.
  useEffect(() => {
    let live = true
    readOr(() => GetPlayerDetail(serverId, player.name), null).then((p) => {
      if (live && p) setHistory({ name: player.name, sessions: p.sessions ?? [] })
    })
    return () => {
      live = false
    }
  }, [serverId, player])

  // A confirm and its reason belong to the player they were opened for.
  useEffect(() => {
    setPending(null)
    setReason('')
  }, [player.name])

  useEffect(() => {
    if (!pending) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      setPending(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pending])

  const run = async (work: Promise<boolean>) => {
    setBusy(true)
    await work
    setBusy(false)
    onMutated()
  }

  const submit = async () => {
    if (!pending) return
    await run(moderate(serverId, pending, player.name, reason))
    setPending(null)
    setReason('')
  }

  const ask = (action: ModerationAction) => {
    setPending(action)
    reasonRef.current?.focus()
  }

  return (
    <>
      <div className="flex min-w-0 items-center gap-3">
        <PlayerAvatar player={player} size={48} />
        <div className="min-w-0 flex-1">
          <InspectorTitle
            sub={
              player.online ? (
                <span className="text-accent">Online</span>
              ) : player.lastOnline ? (
                `Last seen ${fmtDate(player.lastOnline)}`
              ) : (
                'Never joined'
              )
            }
          >
            {player.name}
          </InspectorTitle>
        </div>
      </div>

      {(player.uuid || player.ip) && (
        <Fields>
          {player.uuid && (
            <Field label="UUID" copy={player.uuid}>
              {player.uuid}
            </Field>
          )}
          {player.ip && (
            <Field label="IP" copy={player.ip}>
              {player.ip}
            </Field>
          )}
        </Fields>
      )}

      <GroupHeading>Access</GroupHeading>
      <div className="flex flex-col gap-1">
        {roles.length > 0 && (
          <ControlRow label="Role">
            {locked ? (
              <span>{player.roleName}</span>
            ) : (
              <Combobox
                ariaLabel="Role"
                value={player.role}
                options={roles.map((r) => ({ value: r.id, label: r.name }))}
                onChange={(role) => {
                  if (role !== player.role)
                    run(
                      change('Role change failed', () =>
                        SetPlayerRole(serverId, player.name, role),
                      ),
                    )
                }}
              />
            )}
          </ControlRow>
        )}
        <ControlRow label="OP">
          <span className="flex items-center gap-2">
            <Toggle
              label="OP"
              checked={player.opLevel > 0}
              disabled={locked}
              onChange={(op) =>
                run(change('OP change failed', () => SetPlayerOp(serverId, player.name, op)))
              }
            />
            {player.opLevel > 0 && (
              <span className="text-text-secondary">Level {player.opLevel}</span>
            )}
          </span>
        </ControlRow>
        <ControlRow label="Whitelist">
          <Toggle
            label="Whitelisted"
            checked={player.whitelisted}
            disabled={locked}
            onChange={(on) =>
              run(
                change('Whitelist change failed', () =>
                  SetPlayerWhitelisted(serverId, player.name, on),
                ),
              )
            }
          />
        </ControlRow>
      </div>
      {player.banned && (
        <Fields>
          <Field label="Banned">
            <span className="text-danger">{player.banReason || 'No reason given'}</span>
          </Field>
        </Fields>
      )}

      {sessions.length > 0 && (
        <>
          <GroupHeading>Sessions</GroupHeading>
          <ul className="m-0 flex min-h-24 list-none flex-col gap-2 overflow-y-auto p-0">
            {sessions.map((s) => (
              <li key={s.joined} className="flex shrink-0 justify-between gap-3">
                <span className="text-text-muted">{fmtDate(s.joined)}</span>
                <span>{s.left ? fmtPlayed(s.left - s.joined) : 'Online'}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <InspectorActions>
        {!player.banned && (
          <>
            <FormField label="Reason">
              <TextInput
                ref={reasonRef}
                label="Reason"
                value={reason}
                placeholder="Optional"
                onChange={(e) => setReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && pending) submit()
                }}
              />
            </FormField>
            <div className="mt-1.5 flex gap-1.5">
              {pending ? (
                <>
                  <Button
                    variant={pending === 'ban' ? 'danger' : 'neutral'}
                    size="lg"
                    className="flex-1"
                    disabled={locked}
                    onClick={submit}
                  >
                    Confirm {pending}
                  </Button>
                  <Button size="lg" className="flex-1" onClick={() => setPending(null)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  {player.online && (
                    <Button
                      size="lg"
                      className="flex-1"
                      disabled={locked}
                      onClick={() => ask('kick')}
                    >
                      Kick
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    size="lg"
                    className="flex-1"
                    disabled={locked}
                    onClick={() => ask('ban')}
                  >
                    Ban
                  </Button>
                </>
              )}
            </div>
          </>
        )}
        {player.banned && (
          <Button
            size="lg"
            disabled={locked}
            onClick={() => run(change('Pardon failed', () => PardonPlayer(serverId, player.name)))}
          >
            Pardon
          </Button>
        )}
      </InspectorActions>
    </>
  )
}
