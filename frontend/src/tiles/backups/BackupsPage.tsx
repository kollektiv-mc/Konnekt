import { useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Combobox } from '../../components/ui/Combobox'
import { Dialog, DialogActions } from '../../components/ui/Dialog'
import { Digits } from '../../components/ui/Digits'
import { FadeText } from '../../components/ui/FadeText'
import { Inspector } from '../../components/ui/Inspector'
import { Page, Panel, PanelBar } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { TextInput } from '../../components/ui/TextInput'
import { fmtBytes, fmtClock, fmtDate } from '../../lib/format'
import { isRemoteBrowser } from '../../lib/ipc'
import { useServerStore } from '../../stores/useServerStore'
import { useProcessesStore } from '../../stores/useProcessesStore'
import { useUiStore } from '../../stores/useUiStore'
import { useScheduler } from '../../hooks/useScheduler'
import { BackupDetail } from './BackupDetail'
import { BackupRunningDialog } from './BackupRunningDialog'
import { GrowthBars } from './GrowthBars'
import { WorldBackupDialog } from './WorldBackupDialog'
import { ago, extractID, gbLabel, whenLabel } from './format'
import { useBackupRequest } from './useBackupRequest'
import { useBackups } from './useBackups'
import type { Backup } from './useBackups'
import { useServerWorldNames } from './useServerWorldNames'

type Kind = 'server' | 'world'

const KINDS = [
  { value: 'server', label: 'Server' },
  { value: 'world', label: 'Worlds' },
] as const

const COLUMNS: Record<Kind, string> = {
  server: 'grid-cols-[minmax(0,1fr)_170px_110px_130px]',
  world: 'grid-cols-[minmax(0,1fr)_120px_170px_110px_130px]',
}
// A phone keeps the name, when and the size.
const PHONE_COLUMNS = 'phone:grid-cols-[minmax(0,1fr)_auto_auto]'

interface Confirm {
  title: string
  message: string
  confirmLabel: string
  danger: boolean
  onConfirm: () => void
}

/** A tool opens as a page whether or not it is on the dashboard, so asking for it is all it takes. */
function openScheduler() {
  useUiStore.getState().requestMaximize('scheduler', null)
}

/** The Backups page: the growth of the backups on top, the list beneath it and the selected backup's inspector. */
export function BackupsPage({ serverId }: { serverId: string }) {
  const {
    backups,
    loading,
    listError,
    creating,
    creatingFilename,
    actionError,
    create,
    createWorld,
    restore,
    remove,
    updateMeta,
    openDir,
  } = useBackups(serverId)
  const request = useBackupRequest(serverId, create, creating)
  const running = useServerStore((s) => s.status.running)
  const percent = useProcessesStore((s) => {
    const p = s.processes[serverId]
    return p?.status === 'running' ? p.percent : null
  })
  const { graphs, nextRuns } = useScheduler(serverId)
  const serverWorlds = useServerWorldNames(serverId)

  const [kind, setKind] = useState<Kind>('server')
  const [search, setSearch] = useState('')
  // '' is "All worlds". Only the world view reads it.
  const [worldFilter, setWorldFilter] = useState('')
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [worldDialog, setWorldDialog] = useState(false)
  // Kept through the closing fade, when no dialog is asking any more.
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const ofKind = useMemo(() => backups.filter((b) => b.kind === kind), [backups, kind])
  const worldNames = useMemo(
    () => [...new Set(ofKind.map((b) => b.world).filter((w): w is string => !!w))].sort(),
    [ofKind],
  )
  // A filter whose world has lost its last backup (deleted, say) falls back to
  // all worlds instead of leaving an empty list under a stale choice.
  const activeWorld = kind === 'world' && worldNames.includes(worldFilter) ? worldFilter : ''
  const scoped = useMemo(
    () => (activeWorld ? ofKind.filter((b) => b.world === activeWorld) : ofKind),
    [ofKind, activeWorld],
  )

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return scoped
    if (q.startsWith('#')) {
      const tag = q.slice(1)
      return scoped.filter((b) => b.tags.some((t) => t.toLowerCase().includes(tag)))
    }
    return scoped.filter(
      (b) =>
        b.filename.toLowerCase().includes(q) ||
        b.displayName.toLowerCase().includes(q) ||
        (b.world ?? '').toLowerCase().includes(q) ||
        fmtDate(b.createdAt).toLowerCase().includes(q) ||
        whenLabel(b.createdAt).toLowerCase().includes(q),
    )
  }, [scoped, search])

  const selected = visible.find((b) => b.filename === selectedName) ?? visible[0] ?? null

  // The soonest of the armed schedules that back up; a disabled graph will not run.
  const next = graphs
    .filter(
      (g) => g.enabled && nextRuns[g.id] > 0 && g.nodes.some((n) => n.type === 'action.backup'),
    )
    .map((g) => nextRuns[g.id])
    .sort((a, b) => a - b)[0]

  // The world the picker opens on: the filter's world if one is chosen, else the
  // active world, else the first on disk.
  const pickerWorld =
    [activeWorld, serverWorlds.find((w) => w.active)?.name, serverWorlds[0]?.name].find(
      (n) => n && serverWorlds.some((w) => w.name === n),
    ) ?? ''
  // A world backup needs a world to name; with none on disk there is nothing to ask.
  const noWorlds = kind === 'world' && serverWorlds.length === 0

  const ask = (c: Confirm) => {
    setConfirm(c)
    setConfirmOpen(true)
  }
  const label = (b: Backup) => b.displayName || extractID(b.filename)

  const requestRestore = (b: Backup) => {
    if (running) return
    const target =
      b.kind === 'server' ? 'server files' : b.world ? `"${b.world}" world folder` : 'world folder'
    ask({
      title: 'Restore backup?',
      message: `Restore "${label(b)}"? This will replace your current ${target}.`,
      confirmLabel: 'Restore',
      danger: false,
      onConfirm: () => restore(b.filename),
    })
  }

  const requestDelete = (b: Backup) =>
    ask({
      title: 'Delete backup?',
      message: `Delete "${label(b)}"? This cannot be undone.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: () => remove(b.filename),
    })

  const backUp = () => (kind === 'world' ? setWorldDialog(true) : request.request())

  // Up and Down move the selection and the focus with it.
  const onListKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const at = selected ? visible.indexOf(selected) : 0
    const to =
      visible[Math.max(0, Math.min(visible.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))]
    if (!to) return
    setSelectedName(to.filename)
    e.currentTarget.querySelector<HTMLElement>(`[data-filename="${to.filename}"]`)?.focus()
  }

  const empty = search ? 'No matches' : kind === 'world' ? 'No world backups yet' : 'No backups yet'

  const facts = [
    { label: 'Last backup', value: ofKind[0] ? ago(ofKind[0].createdAt) : 'Never' },
    { label: 'Next', value: next ? fmtClock(next) : '—' },
    {
      label: 'On disk',
      value: gbLabel(
        ofKind.reduce((sum, b) => sum + b.sizeBytes, 0),
        0,
      ),
    },
  ]

  return (
    <Page className="flex-col">
      <section className="bg-surface flex shrink-0 flex-wrap items-stretch">
        <div className="phone:w-full flex min-w-50 flex-col justify-between gap-3 pb-4">
          <PanelBar title="Backups" className="gap-3">
            <Segmented
              options={[...KINDS]}
              value={kind}
              onChange={(k) => setKind(k)}
              label="Backup kind"
            />
          </PanelBar>
          <div className="flex gap-7 px-3">
            {facts.map((f) => (
              <div key={f.label} className="flex flex-col gap-0.5">
                <span className="text-xl font-semibold">
                  <Digits text={f.value} />
                </span>
                <span className="text-text-muted">{f.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="phone:hidden contents">
          <GrowthBars backups={ofKind} />
        </div>
        <div className="phone:w-full phone:flex-row phone:pt-0 phone:*:flex-1 flex flex-col justify-center gap-2 px-3 py-4">
          <Button
            variant="accent"
            size="lg"
            className="px-4!"
            onClick={backUp}
            disabled={request.busy || noWorlds}
          >
            {request.label}
          </Button>
          <Button size="lg" className="px-4!" onClick={openScheduler}>
            Schedule
          </Button>
          {/* OpenBackupDir opens a folder on the desktop: not callable from a remote browser. */}
          {!isRemoteBrowser() && (
            <Button size="lg" className="px-4!" onClick={openDir}>
              Open folder
            </Button>
          )}
        </div>
      </section>

      <div className="flex min-h-0 flex-1 gap-1.5">
        <Panel className="flex-1 py-2">
          <div className="mx-3 mb-1.5 flex gap-1.5">
            <TextInput
              label="Search backups"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1"
            />
            {kind === 'world' && worldNames.length > 0 && (
              <div className="w-44 shrink-0">
                <Combobox
                  ariaLabel="Filter by world"
                  value={activeWorld}
                  onChange={setWorldFilter}
                  options={[
                    { value: '', label: 'All worlds' },
                    ...worldNames.map((w) => ({ value: w, label: w })),
                  ]}
                />
              </div>
            )}
          </div>
          {actionError && (
            <p className="text-danger m-0 px-3 py-1">
              <FadeText>{actionError}</FadeText>
            </p>
          )}

          <div
            className={`text-text-muted grid shrink-0 items-center gap-3 px-3 py-2 ${COLUMNS[kind]} ${PHONE_COLUMNS}`}
          >
            <span>Name</span>
            {kind === 'world' && <span className="phone:hidden">World</span>}
            <span>Created</span>
            <span className="text-right">Size</span>
            <span className="phone:hidden">Tags</span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" onKeyDown={onListKey}>
            {loading ? (
              <p className="text-text-muted m-0 flex flex-1 items-center justify-center">
                Loading…
              </p>
            ) : listError ? (
              <p className="text-danger m-0 flex flex-1 items-center justify-center px-3 text-center">
                {listError}
              </p>
            ) : visible.length === 0 ? (
              <p className="text-text-muted m-0 flex flex-1 items-center justify-center">{empty}</p>
            ) : (
              visible.map((b) => (
                <button
                  key={b.filename}
                  type="button"
                  data-filename={b.filename}
                  onClick={() => {
                    setSelectedName(b.filename)
                    setDetailOpen(true)
                  }}
                  aria-pressed={b === selected}
                  className={`hover:bg-hover grid shrink-0 cursor-pointer items-center gap-3 p-3 text-left ${COLUMNS[kind]} ${PHONE_COLUMNS} ${
                    b === selected ? 'bg-hover' : ''
                  }`}
                >
                  <span className="font-medium">
                    <FadeText>{label(b)}</FadeText>
                  </span>
                  {kind === 'world' && (
                    <span className="text-text-secondary phone:hidden min-w-0">
                      <FadeText>{b.world ?? ''}</FadeText>
                    </span>
                  )}
                  <span className="text-text-secondary">{whenLabel(b.createdAt)}</span>
                  {b.filename === creatingFilename ? (
                    <span className="text-accent text-right">
                      <Digits text={percent === null ? 'Backing up' : `${Math.round(percent)}%`} />
                    </span>
                  ) : (
                    <span className="text-text-secondary text-right">{fmtBytes(b.sizeBytes)}</span>
                  )}
                  <span className="text-text-muted phone:hidden min-w-0">
                    <FadeText>{b.tags.join(', ')}</FadeText>
                  </span>
                </button>
              ))
            )}
          </div>
        </Panel>

        <Inspector
          detail={{
            open: detailOpen && selected?.filename === selectedName,
            label: selected ? label(selected) : 'Backup',
            onBack: () => setDetailOpen(false),
          }}
        >
          {selected ? (
            <BackupDetail
              serverId={serverId}
              backup={selected}
              serverRunning={running}
              inProgress={selected.filename === creatingFilename}
              onRestore={requestRestore}
              onDelete={requestDelete}
              onUpdateMeta={updateMeta}
            />
          ) : (
            <p className="text-text-muted m-0">No backup selected</p>
          )}
        </Inspector>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={confirm?.title ?? ''}
        size="sm"
      >
        <p className="text-text-secondary m-0">{confirm?.message}</p>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button
            variant={confirm?.danger ? 'danger' : 'neutral'}
            onClick={() => {
              setConfirmOpen(false)
              confirm?.onConfirm()
            }}
          >
            {confirm?.confirmLabel}
          </Button>
        </DialogActions>
      </Dialog>
      <WorldBackupDialog
        open={worldDialog}
        worlds={serverWorlds}
        initial={pickerWorld}
        onConfirm={(world) => {
          setWorldDialog(false)
          void createWorld(world)
        }}
        onCancel={() => setWorldDialog(false)}
      />
      <BackupRunningDialog
        open={request.asking}
        onBackUpNow={request.backUpNow}
        onStopAndBackUp={request.stopAndBackUp}
        onCancel={request.cancel}
      />
    </Page>
  )
}
