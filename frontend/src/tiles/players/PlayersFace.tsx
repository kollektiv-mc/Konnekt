import { useRef, useState } from 'react'
import type { Player } from '../../types'
import { Button } from '../../components/ui/Button'
import { Dialog, DialogActions } from '../../components/ui/Dialog'
import { FadeText } from '../../components/ui/FadeText'
import { FillList } from '../../components/ui/FillList'
import { FormField } from '../../components/ui/FormField'
import { TextInput } from '../../components/ui/TextInput'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { useServerStore } from '../../stores/useServerStore'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import { PlayerAvatar } from './PlayerAvatar'
import { moderate } from './moderation'
import type { ModerationAction } from './moderation'

interface Props {
  players: Player[]
  /** False once a roster fetch has failed, see usePlayers. */
  reachable: boolean
  serverId: string
  onMutated: () => void
}

const WIDE_COLUMNS = 'grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.4fr)_120px]'
const WIDE_ROLE_COLUMNS =
  'grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)_120px]'

/** The Players tile on the dashboard: who is on, in the detail the tile's shape has room for. */
export function PlayersFace({ players, reachable, serverId, onMutated }: Props) {
  const shape = useTileShape()
  const maxPlayers = useServerStore((s) => s.status.maxPlayers)
  const online = players.filter((p) => p.online)
  const roles = online.some((p) => p.roleName)
  const columns = roles ? WIDE_ROLE_COLUMNS : WIDE_COLUMNS
  const [asking, setAsking] = useState<{ action: ModerationAction; name: string } | null>(null)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const dialogBody = useRef<HTMLDivElement>(null)
  useDialogFocus(dialogBody, 'input', open ? (asking?.name ?? '') : '')

  const ask = (action: ModerationAction, name: string) => {
    setAsking({ action, name })
    setReason('')
    setOpen(true)
  }
  const submit = async () => {
    if (!asking) return
    setOpen(false)
    await moderate(serverId, asking.action, asking.name, reason)
    onMutated()
  }

  let body
  if (online.length === 0) {
    body = (
      <p className="text-text-muted m-0">
        {reachable ? 'No players online' : 'Server unreachable'}
      </p>
    )
  } else if (shape === 'strip') {
    // One row of whole heads: a head that does not fit wraps under the clip.
    body = (
      <div className="pt-1">
        <div className="flex h-7 flex-wrap gap-1.5 overflow-hidden">
          {online.map((p) => (
            <span key={p.name} role="img" aria-label={p.name} className="flex">
              <PlayerAvatar player={p} size={28} />
            </span>
          ))}
        </div>
      </div>
    )
  } else if (shape === 'wide') {
    body = (
      <div className="flex min-h-0 flex-1 flex-col">
        <div
          className={`text-text-muted -mx-2 grid h-8 shrink-0 items-center gap-x-4 px-2 ${columns}`}
        >
          <span>Player</span>
          {roles && <span>Role</span>}
          <span>OP level</span>
          <span>IP</span>
          <span />
        </div>
        <FillList items={online} rowHeight={32} keyOf={(p) => p.name}>
          {(p) => (
            <div
              className={`group hover:bg-hover -mx-2 grid h-full flex-1 items-center gap-x-4 px-2 ${columns}`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <PlayerAvatar player={p} size={18} />
                <FadeText>{p.name}</FadeText>
              </span>
              {roles && (
                <span className="text-text-muted min-w-0">
                  <FadeText>{p.roleName}</FadeText>
                </span>
              )}
              <span className="text-text-muted">{p.opLevel}</span>
              <span className="text-text-muted min-w-0">
                {p.ip && <FadeText copy={p.ip}>{p.ip}</FadeText>}
              </span>
              <span className="invisible flex justify-end gap-1.5 group-focus-within:visible group-hover:visible">
                <Button size="sm" className="px-2.5! py-1!" onClick={() => ask('kick', p.name)}>
                  Kick
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  className="px-2.5! py-1!"
                  onClick={() => ask('ban', p.name)}
                >
                  Ban
                </Button>
              </span>
            </div>
          )}
        </FillList>
      </div>
    )
  } else {
    body = (
      <FillList items={online} rowHeight={28} gap={2} keyOf={(p) => p.name} moreClass="pl-[26px]">
        {(p) => (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <PlayerAvatar player={p} size={18} />
            <FadeText className="flex-1">{p.name}</FadeText>
            {shape !== 'column' && p.opLevel > 0 && (
              <span className="text-text-muted shrink-0">OP {p.opLevel}</span>
            )}
          </span>
        )}
      </FillList>
    )
  }

  return (
    <>
      <TileMeta>
        {online.length} of {maxPlayers}
      </TileMeta>
      {body}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={asking ? `${asking.action === 'kick' ? 'Kick' : 'Ban'} ${asking.name}` : ''}
        size="sm"
      >
        <div ref={dialogBody} className="contents">
          <FormField label="Reason">
            <TextInput
              label="Reason"
              value={reason}
              placeholder="Optional"
              onChange={(e) => setReason(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
          </FormField>
        </div>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant={asking?.action === 'ban' ? 'danger' : 'neutral'} onClick={submit}>
            Confirm {asking?.action}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
