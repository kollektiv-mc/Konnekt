import { useState } from 'react'
import { BrowseDirectory } from '../../../wailsjs/go/main/App'
import { Button } from '../../components/ui/Button'
import { FadeText } from '../../components/ui/FadeText'
import { Panel, PanelBar } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { Tag } from '../../components/ui/Tag'
import { TextInput } from '../../components/ui/TextInput'
import { fmtDate } from '../../lib/format'
import { isRemoteBrowser } from '../../lib/ipc'
import type {
  ModSyncPlan,
  ModSyncRecord,
  ModSyncRow,
  PackSource,
  PackSourceInput,
  usePackSync,
} from './usePackSync'
import { AlphaBadge } from './AlphaBadge'

// The mods tile's pack section (#454, #456): which pack the server follows,
// what syncing it would do, and the syncs that can be rolled back.

type Sync = ReturnType<typeof usePackSync>

const ACTION_TONE: Record<string, 'muted' | 'accent' | 'warning' | 'danger'> = {
  add: 'muted',
  update: 'muted',
  remove: 'warning',
  disable: 'warning',
  blocked: 'danger',
}

/** Rows that change a file come first, then the ones that leave it be. */
const CHANGES = new Set(['blocked', 'add', 'update', 'remove', 'disable'])

/** The pack page: one panel, headed with its way back. */
function PackTitle({ children }: { children: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {children} <AlphaBadge />
    </span>
  )
}

export function PackPanel({ sync, onBack }: { sync: Sync; onBack: () => void }) {
  return (
    <Panel className="flex-1 pb-2">
      <PackBody sync={sync} onBack={onBack} />
    </Panel>
  )
}

function PackBody({ sync, onBack }: { sync: Sync; onBack: () => void }) {
  const [editing, setEditing] = useState(false)

  if (sync.loading) {
    return <p className="text-text-muted m-0 p-3">Loading…</p>
  }
  if (!sync.source || editing) {
    return (
      <SourceForm
        initial={sync.source}
        busy={sync.busy === 'save'}
        error={sync.error}
        onCancel={sync.source ? () => setEditing(false) : onBack}
        onSave={async (input) => {
          await sync.saveSource(input)
          setEditing(false)
        }}
      />
    )
  }
  return (
    <PackView sync={sync} source={sync.source} onEdit={() => setEditing(true)} onBack={onBack} />
  )
}

function SourceForm({
  initial,
  busy,
  error,
  onSave,
  onCancel,
}: {
  initial: PackSource | null
  busy: boolean
  error: string | null
  onSave: (input: PackSourceInput) => Promise<void>
  onCancel?: () => void
}) {
  const [location, setLocation] = useState<'url' | 'folder'>(
    initial?.location === 'folder' ? 'folder' : 'url',
  )
  const [address, setAddress] = useState(initial?.address ?? '')

  async function browse() {
    const dir = await BrowseDirectory().catch(() => '')
    if (dir) setAddress(dir)
  }

  async function submit() {
    try {
      await onSave({
        location,
        address: address.trim(),
        exclude: initial?.exclude ?? [],
        include: initial?.include ?? [],
      })
    } catch {
      // The hook recorded the message, shown below; the form stays open to fix it.
    }
  }

  return (
    <>
      <PanelBar title={<PackTitle>Pack source</PackTitle>} />
      <div className="flex flex-col gap-3 px-3">
        <div className="self-start">
          <Segmented
            options={[
              { value: 'url', label: 'URL' },
              { value: 'folder', label: 'Folder' },
            ]}
            value={location}
            onChange={setLocation}
            label="Pack location"
          />
        </div>
        <div className="flex gap-1.5">
          <TextInput
            label={location === 'url' ? 'Address of pack.toml' : 'Folder holding pack.toml'}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={location === 'url' ? 'https://…/pack.toml' : '/path/to/pack'}
            className="flex-1"
          />
          {location === 'folder' && !isRemoteBrowser() && <Button onClick={browse}>Browse</Button>}
        </div>
        {error && (
          <p role="alert" className="text-danger m-0">
            {error}
          </p>
        )}
        <div className="flex gap-1.5">
          <Button variant="accent" onClick={submit} disabled={busy || !address.trim()}>
            Save
          </Button>
          {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        </div>
      </div>
    </>
  )
}

function PackView({
  sync,
  source,
  onEdit,
  onBack,
}: {
  sync: Sync
  source: PackSource
  onEdit: () => void
  onBack: () => void
}) {
  const plan = sync.plan
  const canRollBack = sync.history.some((r) => !r.rolledBack)
  const canApply =
    !!plan && plan.blockers.length === 0 && (!plan.upToDate || plan.adopted > 0) && !sync.busy

  // A list change drops the plan, so it is made again to show the effect.
  async function setLists(exclude: string[], include: string[]) {
    try {
      await sync.saveSource({
        location: source.location === 'folder' ? 'folder' : 'url',
        address: source.address,
        exclude,
        include,
      })
      await sync.check()
    } catch {
      // Recorded by the hook and shown in the panel.
    }
  }

  async function act(call: () => Promise<void>) {
    try {
      await call()
    } catch {
      // Recorded by the hook and shown in the panel.
    }
  }

  return (
    <>
      <PanelBar title={<PackTitle>Pack</PackTitle>}>
        <span className="text-text-secondary phone:basis-full min-w-0 flex-1">
          <FadeText copy={source.address}>{source.address}</FadeText>
        </span>
        <Button onClick={onEdit}>Change</Button>
        <Button onClick={() => act(sync.clearSource)} disabled={!!sync.busy}>
          Unbind
        </Button>
        <Button className="ml-2" onClick={onBack}>
          Back to mods
        </Button>
      </PanelBar>
      <div className="flex shrink-0 items-center gap-2 px-3 pb-3">
        <span className="text-text-muted min-w-0 flex-1 truncate">
          {plan ? `${plan.packName} ${plan.packVersion}` : lastApplied(sync.history)}
        </span>
        {canRollBack && (
          <Button onClick={() => act(sync.rollback)} disabled={!!sync.busy}>
            {sync.busy === 'rollback' ? 'Rolling back…' : 'Roll back'}
          </Button>
        )}
        <Button onClick={() => act(sync.check)} disabled={!!sync.busy}>
          {sync.busy === 'plan' ? 'Checking…' : 'Check'}
        </Button>
        <Button variant="accent" onClick={() => act(sync.apply)} disabled={!canApply}>
          {sync.busy === 'apply' ? 'Applying…' : 'Apply'}
        </Button>
      </div>
      {sync.error && (
        <p role="alert" className="text-danger m-0 shrink-0 px-3 pb-2">
          {sync.error}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {plan ? (
          <PlanView
            plan={plan}
            source={source}
            disabled={!!sync.busy}
            onLists={(exclude, include) => setLists(exclude, include)}
          />
        ) : (
          <History records={sync.history} />
        )}
      </div>
    </>
  )
}

function lastApplied(history: ModSyncRecord[]): string {
  const last = history.find((r) => !r.rolledBack)
  return last ? `${last.packName} ${last.packVersion}` : 'Not synced yet'
}

function PlanView({
  plan,
  source,
  disabled,
  onLists,
}: {
  plan: ModSyncPlan
  source: PackSource
  disabled: boolean
  onLists: (exclude: string[], include: string[]) => void
}) {
  const rows = [...plan.rows].sort(
    (a, b) => Number(CHANGES.has(b.action)) - Number(CHANGES.has(a.action)),
  )
  const exclude = source.exclude ?? []
  const include = source.include ?? []

  function toggle(row: ModSyncRow) {
    if (exclude.includes(row.key)) {
      onLists(
        exclude.filter((k) => k !== row.key),
        include,
      )
    } else if (include.includes(row.key)) {
      onLists(
        exclude,
        include.filter((k) => k !== row.key),
      )
    } else if (row.side === 'client' && (row.action === 'skip' || row.action === 'disable')) {
      onLists(exclude, [...include, row.key])
    } else {
      onLists([...exclude, row.key], include)
    }
  }

  function toggleLabel(row: ModSyncRow): string | null {
    if (exclude.includes(row.key) || include.includes(row.key)) return 'Reset'
    if (row.action === 'remove' || row.action === 'blocked') return null
    if (row.action === 'skip' || row.action === 'disable') {
      return row.side === 'client' ? 'Install here' : null
    }
    return 'Exclude'
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-text-muted m-0 px-3">
        {plan.upToDate
          ? 'Up to date.'
          : `${plan.added} to add, ${plan.updated} to update, ${plan.removed} to remove, ${plan.disabled} to disable.`}{' '}
        {plan.kept + plan.adopted} kept, {plan.skipped} skipped.
      </p>
      {plan.blockers.map((b) => (
        <p key={b} role="alert" className="text-danger m-0 px-3">
          {b}
        </p>
      ))}
      {plan.warnings.map((w) => (
        <p key={w} className="text-warning m-0 px-3">
          {w}
        </p>
      ))}
      <ul className="m-0 flex list-none flex-col p-0">
        {rows.map((row) => {
          const label = row.key ? toggleLabel(row) : null
          return (
            <li
              key={row.action + row.fileName}
              className="hover:bg-hover group flex items-center gap-3 px-3 py-2"
            >
              <Tag tone={ACTION_TONE[row.action] ?? 'muted'} className="w-16 justify-center">
                {row.action}
              </Tag>
              <div className="min-w-0 flex-1">
                <FadeText>{row.from ? `${row.from} → ${row.fileName}` : row.fileName}</FadeText>
                <span className="text-text-muted">
                  <FadeText>{row.note || row.reason}</FadeText>
                </span>
              </div>
              {label && (
                <Button
                  variant="quiet"
                  size="sm"
                  onClick={() => toggle(row)}
                  disabled={disabled}
                  className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                >
                  {label}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function History({ records }: { records: ModSyncRecord[] }) {
  if (records.length === 0) {
    return <p className="text-text-muted m-0 px-3">Check the pack to see what a sync would do.</p>
  }
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {records.map((r) => (
        <li key={r.id} className="hover:bg-hover flex items-center gap-3 px-3 py-2">
          <span className="min-w-0 flex-1 truncate">
            {r.packName} {r.packVersion}
          </span>
          <span className="text-text-muted shrink-0">
            +{r.added} ~{r.updated} -{r.removed}
          </span>
          <span className="text-text-muted shrink-0">{fmtDate(r.appliedAt)}</span>
          {r.rolledBack && <Tag>Rolled back</Tag>}
        </li>
      ))}
    </ul>
  )
}
