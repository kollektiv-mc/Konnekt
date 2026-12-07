import { useEffect, useRef, useState } from 'react'
import { GetPlayerDetail, PardonPlayer } from '../../../wailsjs/go/main/App'
import type { Player } from '../../types'
import { Button } from '../../components/ui/Button'
import {
  Field,
  Fields,
  GroupHeading,
  InspectorActions,
  InspectorTitle,
} from '../../components/ui/Inspector'
import { TextInput } from '../../components/ui/TextInput'
import { FormField } from '../../components/ui/FormField'
import { hasWailsBridge, readOr } from '../../lib/ipc'
import { fmtDate } from '../../lib/format'
import { PlayerAvatar } from './PlayerAvatar'
import { moderate } from './moderation'
import type { ModerationAction } from './moderation'

interface Props {
  player: Player
  serverId: string
  /**
   * Refresh the roster after a mutation. A kick also produces a player:left
   * the roster hook already listens for, but banning an offline player and
   * pardoning only rewrite banned-players.json: no event covers those.
   */
  onMutated: () => void
}

/** What the Players inspector shows for one player, and the moderation actions. */
export function PlayerDetail({ player: initial, serverId, onMutated }: Props) {
  const [detail, setDetail] = useState<Player | null>(null)
  const [pending, setPending] = useState<ModerationAction | null>(null)
  const [reason, setReason] = useState('')
  const reasonRef = useRef<HTMLInputElement>(null)
  const player = detail && detail.name === initial.name ? detail : initial

  // Fresh detail on selection and on every roster refresh.
  useEffect(() => {
    let live = true
    readOr(() => GetPlayerDetail(serverId, initial.name), null).then((p) => {
      if (live && p) setDetail(p)
    })
    return () => {
      live = false
    }
  }, [serverId, initial])

  // A confirm and its reason belong to the player they were opened for.
  useEffect(() => {
    setPending(null)
    setReason('')
  }, [initial.name])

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

  const submit = async () => {
    if (!pending) return
    await moderate(serverId, pending, player.name, reason)
    setPending(null)
    setReason('')
    onMutated()
  }

  const pardon = async () => {
    if (hasWailsBridge()) await PardonPlayer(serverId, player.name).catch(console.error)
    // A read, so readOr: the fallback is the player as already shown.
    setDetail(await readOr(() => GetPlayerDetail(serverId, player.name), player))
    onMutated()
  }

  const ask = (action: ModerationAction) => {
    setPending(action)
    reasonRef.current?.focus()
  }

  const groups = player.groups?.length ? player.groups.join(', ') : player.primaryGroup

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
                'Offline'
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
      <Fields>
        <Field label="Groups">{groups || 'None'}</Field>
        <Field label="OP level">{player.opLevel > 0 ? player.opLevel : 'None'}</Field>
        <Field label="Whitelist">{player.whitelisted ? 'Yes' : 'No'}</Field>
        {player.banned && (
          <Field label="Banned">
            <span className="text-danger">{player.banReason || 'No reason given'}</span>
          </Field>
        )}
      </Fields>

      {(player.online || player.banned) && (
        <InspectorActions>
          {player.online && (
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
                    <Button size="lg" className="flex-1" onClick={() => ask('kick')}>
                      Kick
                    </Button>
                    <Button
                      variant="danger"
                      size="lg"
                      className="flex-1"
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
            <Button size="lg" onClick={pardon}>
              Pardon
            </Button>
          )}
        </InspectorActions>
      )}
    </>
  )
}
