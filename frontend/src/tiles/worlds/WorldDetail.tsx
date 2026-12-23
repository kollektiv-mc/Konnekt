import { useRef, useState } from 'react'
import { StartServer, StopServer } from '../../../wailsjs/go/main/App'
import { Button } from '../../components/ui/Button'
import { Dialog, DialogActions } from '../../components/ui/Dialog'
import { FadeText } from '../../components/ui/FadeText'
import { FormField } from '../../components/ui/FormField'
import {
  Field,
  Fields,
  GroupHeading,
  InspectorActions,
  InspectorTitle,
} from '../../components/ui/Inspector'
import { TextInput } from '../../components/ui/TextInput'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { errMsg, isRemoteBrowser } from '../../lib/ipc'
import { relativeMs } from '../../lib/format'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { useServerStore } from '../../stores/useServerStore'
import { DimensionBars } from './DimensionBars'
import type { WorldSystem } from './useWorlds'
import { backupsOfWorld } from './useWorldBackups'
import type { WorldBackup } from './useWorldBackups'
import { backupWhen, capitalise } from './when'

interface Props {
  world: WorldSystem
  onSetActive: (name: string) => Promise<void>
  onDelete: (name: string) => Promise<void>
  onRename: (old: string, next: string) => Promise<void>
  onDuplicate: (name: string, next: string) => Promise<void>
  onOpenFolder: (name: string) => Promise<void>
  onBackup: (name: string) => Promise<void>
  /** Every world-kind backup of the server; the inspector shows this world's. */
  backups: WorldBackup[]
  onRestoreBackup: (filename: string) => Promise<void>
  onDeleteBackup: (filename: string) => Promise<void>
  onRefresh: () => void
}

// How many of a world's backups the inspector lists; the Backups tile has the rest.
const BACKUP_ROWS = 3

type Ask =
  | { kind: 'rename' | 'duplicate' | 'delete' | 'switch' }
  | { kind: 'restore' | 'removeBackup'; backup: WorldBackup }

const NAME_LABEL: Partial<Record<Ask['kind'], string>> = {
  rename: 'New name',
  duplicate: 'Name of the copy',
}

const CONFIRM_LABEL: Record<Ask['kind'], string> = {
  rename: 'Rename',
  duplicate: 'Duplicate',
  delete: 'Delete',
  switch: 'Switch and restart',
  restore: 'Restore',
  removeBackup: 'Delete',
}

const DIALOG_BODY: Record<Ask['kind'], string> = {
  rename: '',
  duplicate: '',
  delete: 'The world is deleted permanently.',
  switch: 'The server is running. Switching stops it.',
  restore: 'The current world is replaced with this backup.',
  removeBackup: 'The backup is deleted permanently.',
}

const DANGEROUS = new Set<Ask['kind']>(['delete', 'removeBackup'])

const backupName = (b: WorldBackup) => b.displayName || b.filename.replace(/\.zip$/, '')

/** The inspector of the selected world: what it holds, its backups, and what can be done to it. */
export function WorldDetail({
  world,
  onSetActive,
  onDelete,
  onRename,
  onDuplicate,
  onOpenFolder,
  onBackup,
  backups,
  onRestoreBackup,
  onDeleteBackup,
  onRefresh,
}: Props) {
  const activeId = useServerConfigStore((s) => s.activeId)
  const running = useServerStore((s) => s.status.running)

  // `ask` stays set through the closing fade, so the dialog does not empty out as it leaves.
  const [ask, setAsk] = useState<Ask>({ kind: 'delete' })
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const dialogBody = useRef<HTMLDivElement>(null)
  useDialogFocus(dialogBody, 'input', open ? ask.kind : '')

  const worldBackups = backupsOfWorld(backups, world.name)
  const meta = world.meta
  const sub = meta.found
    ? [meta.gameMode && capitalise(meta.gameMode), meta.hardcore && 'hardcore', meta.version]
        .filter(Boolean)
        .join(', ')
    : undefined

  const openAsk = (next: Ask, initialName = '') => {
    setErr('')
    setName(initialName)
    setAsk(next)
    setOpen(true)
  }

  async function run(fn: () => Promise<void>, closes = true) {
    setBusy(true)
    setErr('')
    try {
      await fn()
      if (closes) setOpen(false)
    } catch (e) {
      setErr(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const setActive = () =>
    running ? openAsk({ kind: 'switch' }) : run(() => onSetActive(world.name), false)

  async function switchWorld(restart: boolean) {
    await run(async () => {
      await StopServer(activeId)
      await onSetActive(world.name)
      if (restart) await StartServer(activeId)
      onRefresh()
      setOpen(false)
    }, false)
  }

  const error = err && <p className="text-danger m-0">{err}</p>
  const naming = NAME_LABEL[ask.kind] ?? null
  const dialogTitle =
    ask.kind === 'rename' || ask.kind === 'duplicate'
      ? `${CONFIRM_LABEL[ask.kind]} world`
      : ask.kind === 'delete'
        ? `Delete ${world.name}?`
        : ask.kind === 'switch'
          ? `Switch to ${world.name}?`
          : ask.kind === 'restore'
            ? 'Restore backup?'
            : 'Delete backup?'

  const confirm = () => {
    if (ask.kind === 'switch') return switchWorld(true)
    return run(() => {
      switch (ask.kind) {
        case 'rename':
          return onRename(world.name, name)
        case 'duplicate':
          return onDuplicate(world.name, name)
        case 'delete':
          return onDelete(world.name)
        case 'restore':
          return onRestoreBackup(ask.backup.filename)
        case 'removeBackup':
          return onDeleteBackup(ask.backup.filename)
        default:
          return Promise.resolve()
      }
    })
  }

  return (
    <>
      <InspectorTitle sub={sub}>{world.name}</InspectorTitle>

      <DimensionBars world={world} variant="page" />

      <Fields>
        {meta.found && meta.seed && (
          <Field label="Seed" copy={meta.seed}>
            {meta.seed}
          </Field>
        )}
        {meta.found && (
          <Field label="Spawn">
            {meta.spawnX}, {meta.spawnY}, {meta.spawnZ}
          </Field>
        )}
        {meta.found && meta.difficulty && (
          <Field label="Difficulty">{capitalise(meta.difficulty)}</Field>
        )}
        {meta.found && meta.lastPlayed > 0 && (
          <Field label="Played">{relativeMs(meta.lastPlayed)}</Field>
        )}
        <Field label="Modified">{relativeMs(world.modified)}</Field>
      </Fields>

      <div className="flex flex-col gap-0.5">
        <GroupHeading aside={worldBackups.length}>In backups</GroupHeading>
        {worldBackups.length === 0 && <p className="text-text-muted m-0 py-2">No backups yet</p>}
        {worldBackups.slice(0, BACKUP_ROWS).map((b) => (
          <div
            key={b.filename}
            className="group hover:bg-hover relative -mx-2 flex items-center gap-3 px-2 py-2"
          >
            <span className="min-w-0 flex-1">
              <FadeText>{backupName(b)}</FadeText>
            </span>
            <span className="grid shrink-0 justify-items-end">
              <span className="text-text-secondary col-start-1 row-start-1 group-focus-within:invisible group-hover:invisible">
                {backupWhen(b.createdAt)}
              </span>
              <span className="invisible col-start-1 row-start-1 flex gap-1 group-focus-within:visible group-hover:visible">
                <Button
                  size="sm"
                  variant="quiet"
                  className="-my-0.5"
                  disabled={busy || running}
                  onClick={() => openAsk({ kind: 'restore', backup: b })}
                >
                  Restore
                </Button>
                <Button
                  size="sm"
                  variant="danger-quiet"
                  className="-my-0.5"
                  disabled={busy}
                  onClick={() => openAsk({ kind: 'removeBackup', backup: b })}
                >
                  Delete
                </Button>
              </span>
            </span>
          </div>
        ))}
      </div>

      <InspectorActions>
        {!open && error}
        <Button size="lg" disabled={busy} onClick={() => run(() => onBackup(world.name), false)}>
          Back up now
        </Button>
        {!world.active && (
          <Button size="lg" disabled={busy} onClick={setActive}>
            Set active
          </Button>
        )}
        <Button
          size="lg"
          disabled={busy}
          onClick={() => openAsk({ kind: 'duplicate' }, `${world.name}_copy`)}
        >
          Duplicate
        </Button>
        <Button
          size="lg"
          disabled={busy || running}
          onClick={() => openAsk({ kind: 'rename' }, world.name)}
        >
          Rename
        </Button>
        {/* OpenWorldFolder opens a folder on the desktop: not callable from a remote browser. */}
        {!isRemoteBrowser() && (
          <Button
            size="lg"
            disabled={busy}
            onClick={() => run(() => onOpenFolder(world.name), false)}
          >
            Open folder
          </Button>
        )}
        {!world.active && (
          <Button
            size="lg"
            variant="danger"
            disabled={busy || running}
            onClick={() => openAsk({ kind: 'delete' })}
          >
            Delete
          </Button>
        )}
      </InspectorActions>

      <Dialog open={open} onClose={() => setOpen(false)} title={dialogTitle} size="sm">
        {naming ? (
          <div ref={dialogBody} className="contents">
            <FormField label={naming}>
              <TextInput
                label={naming}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && name && !busy && confirm()}
              />
            </FormField>
          </div>
        ) : (
          <p className="text-text-secondary m-0">{DIALOG_BODY[ask.kind]}</p>
        )}
        {open && error}
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Cancel</Button>
          {ask.kind === 'switch' && (
            <Button disabled={busy} onClick={() => switchWorld(false)}>
              Switch
            </Button>
          )}
          <Button
            variant={DANGEROUS.has(ask.kind) ? 'danger' : 'neutral'}
            disabled={busy || (naming !== null && !name)}
            onClick={confirm}
          >
            {CONFIRM_LABEL[ask.kind]}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
