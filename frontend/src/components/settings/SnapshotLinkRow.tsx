import { useState } from 'react'
import { useDestinationsStore } from '../../stores/useDestinationsStore'
import type { Destination, SnapshotLinkResult } from '../../stores/useDestinationsStore'
import { errMsg } from '../../lib/ipc'
import { Toggle } from '../ui/Toggle'
import { CopyButton } from './CopyButton'
import { Button } from '../ui/Button'
import { ListRow } from '../ui/SettingRow'

type Confirming = 'mode' | 'rotate' | null

interface Note {
  text: string
  /** True for a refusal or for a link that could not be fully retired. */
  bad: boolean
}

/**
 * One saved destination's private snapshot link (#561): the mode, Copy link and,
 * in private mode, Rotate link. A move rewrites the published snapshot's index
 * under a new address and changes the address everyone uses, so the mode switch
 * and Rotate each ask first.
 *
 * The link itself is fetched on the click that copies it and goes straight to
 * the clipboard. It is never in this component's state or the store's.
 */
export function SnapshotLinkRow({ destination }: { destination: Destination }) {
  const { getSnapshotLink, setSnapshotLinkPrivate, rotateSnapshotLink } = useDestinationsStore()
  const [confirming, setConfirming] = useState<Confirming>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<Note | null>(null)
  const isPrivate = destination.privateLink

  const show = (result: SnapshotLinkResult) =>
    setNote({ text: result.message, bad: result.oldLinkStillWorks })

  // A refusal is recorded in the store's `error`, shown in the pane's banner, and
  // repeated here beside the button that was pressed, which is where it is read.
  const move = async (call: () => Promise<SnapshotLinkResult>) => {
    setConfirming(null)
    setBusy(true)
    setNote(null)
    try {
      show(await call())
    } catch (e) {
      setNote({ text: errMsg(e), bad: true })
    } finally {
      setBusy(false)
    }
  }

  const onCopied = (error: string | null) => setNote(error ? { text: error, bad: true } : null)

  const fetchLink = async () => (await getSnapshotLink(destination.id)).link

  return (
    <div className="flex flex-col">
      <ListRow label="Snapshot link" sub={isPrivate ? 'Private link' : 'Public'}>
        {/* Last on a phone, at the row's end with every other switch. */}
        <span className="phone:order-last flex">
          <Toggle
            label={`Private link for ${destination.name}`}
            checked={isPrivate}
            disabled={busy}
            onChange={() => setConfirming('mode')}
          />
        </span>
        <CopyButton text={fetchLink} label="Copy link" onResult={onCopied} />
        {isPrivate && (
          <Button
            disabled={busy}
            onClick={() => setConfirming('rotate')}
            aria-label={`Rotate link for ${destination.name}`}
          >
            Rotate link
          </Button>
        )}
      </ListRow>

      {confirming === 'mode' && (
        <div className="flex flex-wrap items-center gap-2 py-2">
          <span className="text-text-muted text-xs">
            {isPrivate
              ? 'Make the published snapshot public again? The private link stops working.'
              : 'Move the published snapshot under a private link? The address everyone uses now stops working.'}
          </span>
          <Button
            disabled={busy}
            onClick={() => void move(() => setSnapshotLinkPrivate(destination.id, !isPrivate))}
          >
            Confirm switch
          </Button>
          <Button variant="quiet" onClick={() => setConfirming(null)}>
            Keep
          </Button>
        </div>
      )}
      {confirming === 'rotate' && (
        <div className="flex flex-wrap items-center gap-2 py-2">
          <span className="text-text-muted text-xs">
            Everyone with the current link loses access. The snapshot is moved to a new one.
          </span>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => void move(() => rotateSnapshotLink(destination.id))}
          >
            Confirm rotate
          </Button>
          <Button variant="quiet" onClick={() => setConfirming(null)}>
            Keep
          </Button>
        </div>
      )}

      {busy && (
        <p role="status" className="text-text-muted m-0 py-2 text-xs">
          Moving the published snapshot.
        </p>
      )}
      {note && !busy && (
        <p
          role="status"
          className={`m-0 py-2 text-xs ${note.bad ? 'text-danger' : 'text-text-secondary'}`}
        >
          {note.text}
        </p>
      )}
    </div>
  )
}
