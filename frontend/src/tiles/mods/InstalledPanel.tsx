import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { DetailPane } from '../../components/ui/DetailPane'
import { Dialog, DialogActions } from '../../components/ui/Dialog'
import { FadeText } from '../../components/ui/FadeText'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import { Panel, PanelBar } from '../../components/ui/Panel'
import { Tag } from '../../components/ui/Tag'
import { TextInput } from '../../components/ui/TextInput'
import { Toggle } from '../../components/ui/Toggle'
import { ChevronRight, RotateCw } from '../../lib/icons'
import { useIsPhone } from '../../hooks/useIsPhone'
import { errMsg } from '../../lib/ipc'
import { fmtBytes } from '../../lib/format'
import { LifecycleConfirmDialog } from '../../components/commands/CommandDialogs'
import { useLifecycle } from '../../components/commands/useLifecycle'
import { AlphaBadge } from './AlphaBadge'
import { AttentionPanel } from './AttentionPanel'
import type { AttentionItem } from './AttentionPanel'
import { ClientOnlyBadge } from './ClientOnlyBadge'
import { ModIcon } from './ModIcon'
import { ModInspector } from './ModInspector'
import { ModPreviewDialog } from './ModPreviewDialog'
import type { PreviewTab } from './ModPreviewDialog'
import { OptionMenu } from './OptionMenu'
import { bareName, visibleMods } from './modList'
import type { ListView, SortKey, SourceFilter, StatusFilter } from './modList'
import { usePendingChanges } from './usePendingChanges'
import type {
  InstalledMod,
  InstallProgress,
  ModProject,
  ModVersion,
  ModUpdateInfo,
  ResolvedDependency,
} from './useMods'

interface Props {
  serverId: string
  mods: InstalledMod[]
  loading: boolean
  error: string | null
  installProgress: InstallProgress
  installing: boolean
  serverRunning: boolean
  kind: 'mods' | 'plugins'
  updates: Record<string, ModUpdateInfo>
  onSetEnabled: (fileName: string, enabled: boolean) => Promise<void>
  onUninstall: (fileName: string) => Promise<void>
  onChangeVersion: (oldFileName: string, newVersionId: string) => Promise<void>
  // For the preview dialog, mirroring useMods
  selectedProject: ModProject | null
  projectLoading: boolean
  versions: ModVersion[]
  versionsLoading: boolean
  versionsError?: string | null
  installError: string | null
  onSelectProject: (mod: InstalledMod) => Promise<void>
  onClearProject: () => void
  onGetVersions: (projectId: string) => void
  onGetAllVersions: (projectId: string) => void
  onResolveDeps: (versionId: string) => Promise<ResolvedDependency[]>
  onInstall: (versionIds: string[]) => Promise<void>
  onOpenInBrowser: (mod: InstalledMod) => void
  // The top row's actions
  refreshing: boolean
  onRefresh: () => void
  onFind: () => void
  /** Absent where the action is not offered: a pack is for mods, and a file dialog needs the desktop. */
  onPack?: () => void
  onAddFiles?: () => void
  /** Why the last Add files failed; it sits under the top row, where the button is. */
  addError: string | null
}

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'name', label: 'Name' },
  { value: 'date', label: 'Date installed' },
  { value: 'size', label: 'Size' },
]

const STATUSES: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
]

const SOURCES: { value: SourceFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'modrinth', label: 'Modrinth' },
  { value: 'curseforge', label: 'CurseForge' },
  { value: 'local', label: 'Local' },
]

// A phone keeps the icon and the name.
const COLUMNS = 'grid-cols-[24px_minmax(0,1fr)_140px_90px] phone:grid-cols-[24px_minmax(0,1fr)]'

const NOTES = {
  added: 'Added, starts on restart',
  updated: 'Updated, applies on restart',
  enabled: 'Turned on, starts on restart',
  disabled: 'Turned off, stops on restart',
} as const

export function InstalledPanel(props: Props) {
  const {
    serverId,
    mods,
    loading,
    error,
    installProgress,
    installing,
    serverRunning,
    kind,
    updates,
    onSetEnabled,
    onUninstall,
    onChangeVersion,
    onSelectProject,
    onClearProject,
  } = props
  const noun = kind === 'plugins' ? 'plugin' : 'mod'
  const [view, setView] = useState<ListView>({
    search: '',
    sort: 'name',
    status: 'all',
    source: 'all',
  })
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [attentionOpen, setAttentionOpen] = useState(false)
  const isPhone = useIsPhone()
  const [togglingFile, setTogglingFile] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  // The mod a dialog is about stays set through the closing fade; `open` says whether it shows.
  const [removeMod, setRemoveMod] = useState<InstalledMod | null>(null)
  const [removeOpen, setRemoveOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [previewMod, setPreviewMod] = useState<InstalledMod | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewTab, setPreviewTab] = useState<PreviewTab>('about')
  const lifecycle = useLifecycle(serverId)
  const { pending, removed } = usePendingChanges(mods, serverRunning)

  const visible = visibleMods(mods, view)
  const selected = visible.find((m) => m.fileName === selectedFile) ?? visible[0] ?? null

  // Runs a write and says why it failed: the hook's own error is the browse flow's.
  const attempt = async (call: () => Promise<void>) => {
    setActionError(null)
    try {
      await call()
    } catch (e: unknown) {
      setActionError(errMsg(e))
    }
  }

  const toggle = async (fileName: string, enabled: boolean) => {
    setTogglingFile(fileName)
    await attempt(() => onSetEnabled(fileName, enabled))
    setTogglingFile(null)
  }

  const remove = async () => {
    if (!removeMod) return
    setRemoving(true)
    await attempt(() => onUninstall(removeMod.fileName))
    setRemoving(false)
    setRemoveOpen(false)
  }

  const openPreview = async (mod: InstalledMod, tab: PreviewTab) => {
    setPreviewMod(mod)
    setPreviewTab(tab)
    setPreviewOpen(true)
    if (mod.source !== 'local' && mod.projectId) await onSelectProject(mod)
  }

  const closePreview = () => {
    setPreviewOpen(false)
    onClearProject()
  }

  // One row per mod, saying the most pressing thing about it.
  const attention: AttentionItem[] = []
  const seen = new Set<string>()
  const add = (mod: InstalledMod, note: string, action?: AttentionItem['action']) => {
    if (seen.has(mod.fileName)) return
    seen.add(mod.fileName)
    attention.push({
      fileName: mod.fileName,
      name: mod.displayName,
      iconUrl: mod.iconUrl,
      note,
      action,
    })
  }
  for (const { mod, kind: k } of pending) {
    const undo =
      k === 'added'
        ? () => attempt(() => onUninstall(mod.fileName))
        : k === 'updated'
          ? undefined
          : () => toggle(mod.fileName, k === 'disabled')
    add(mod, NOTES[k], undo && { label: 'Undo', run: () => void undo() })
  }
  for (const mod of mods) {
    const info = updates[mod.fileName]
    if (info?.updateAvailable) {
      add(mod, 'Update available', {
        label: 'Update',
        run: () => void attempt(() => onChangeVersion(mod.fileName, info.latestVersionId)),
      })
    }
  }
  for (const mod of mods) {
    if (!mod.enabled) {
      add(mod, 'Turned off', { label: 'Turn on', run: () => void toggle(mod.fileName, true) })
    }
  }
  const restartCount = pending.length + removed

  // Emptied, the page is gone; the next item must not bring it back unasked.
  if (attentionOpen && attention.length === 0) setAttentionOpen(false)

  const attentionPanel = (
    <AttentionPanel
      items={attention}
      busy={togglingFile !== null || installing}
      restartCount={serverRunning ? restartCount : 0}
      restarting={lifecycle.busy === 'restart'}
      restartError={lifecycle.error}
      onRestart={() => lifecycle.request('restart')}
      onSelect={(f) => {
        setAttentionOpen(false)
        setView({ search: '', sort: view.sort, status: 'all', source: 'all' })
        setSelectedFile(f)
        setDetailOpen(true)
      }}
    />
  )

  return (
    <>
      <Panel className="flex-1 pb-2">
        <PanelBar title={kind === 'plugins' ? 'Plugins' : 'Mods'}>
          {/* On a phone: the filter, then the count with the menus at the end,
              then the actions at the end, so both rows end at one edge. */}
          <span className="text-text-muted phone:mr-0 phone:flex-1 mr-2 whitespace-nowrap">
            {mods.length} {mods.length === 1 ? noun : kind}
          </span>
          <TextInput
            label={`Filter ${kind}`}
            placeholder="Filter"
            value={view.search}
            onChange={(e) => setView({ ...view, search: e.target.value })}
            className="phone:order-first phone:max-w-none phone:basis-full max-w-86 min-w-24 flex-1 py-1.5!"
          />
          <OptionMenu
            label={`Sort: ${SORTS.find((s) => s.value === view.sort)?.label}`}
            groups={[{ options: SORTS.map((s) => ({ ...s, active: s.value === view.sort })) }]}
            onPick={(_, v) => setView({ ...view, sort: v as SortKey })}
          />
          <OptionMenu
            label={view.status !== 'all' || view.source !== 'all' ? 'Show · 1' : 'Show'}
            closeOnPick={false}
            groups={[
              {
                heading: 'Status',
                options: STATUSES.map((s) => ({ ...s, active: s.value === view.status })),
              },
              {
                heading: 'Source',
                options: SOURCES.map((s) => ({ ...s, active: s.value === view.source })),
              },
            ]}
            onPick={(g, v) =>
              setView(
                g === 0
                  ? { ...view, status: v as StatusFilter }
                  : { ...view, source: v as SourceFilter },
              )
            }
          />
          <div className="phone:basis-full phone:justify-end ml-auto flex shrink-0 items-center gap-2">
            <IconButton onClick={props.onRefresh} label="Refresh">
              <span className={props.refreshing ? 'opacity-40' : ''}>
                <Icon icon={RotateCw} />
              </span>
            </IconButton>
            {props.onPack && (
              <Button className="inline-flex items-center gap-1.5 *:-my-0.5" onClick={props.onPack}>
                {/* The tag is 4px taller than a line of text: it overhangs the
                    padding, so this button stays as tall as its neighbours. */}
                Pack <AlphaBadge />
              </Button>
            )}
            {props.onAddFiles && <Button onClick={props.onAddFiles}>Add files</Button>}
            <Button variant="accent" onClick={props.onFind}>
              Find {kind}
            </Button>
          </div>
        </PanelBar>

        {(props.addError || actionError) && (
          <p role="alert" className="text-danger m-0 shrink-0 px-3 pb-2">
            {props.addError ?? actionError}
          </p>
        )}

        <div className="text-text-muted flex shrink-0 items-center gap-3 px-3 py-1">
          <div className={`grid min-w-0 flex-1 items-center gap-3 ${COLUMNS}`}>
            <span />
            <span>Name</span>
            <span className="phone:hidden">Version</span>
            <span className="phone:hidden text-right">Size</span>
          </div>
          <span className="w-10 text-right">On</span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {error && <p className="text-danger m-0 px-3 py-2">{error}</p>}
          {loading && <p className="text-text-muted m-0 px-3 py-2">Loading…</p>}
          {!loading && !error && visible.length === 0 && (
            <p className="text-text-muted m-0 flex flex-1 items-center justify-center">
              {mods.length === 0
                ? `No ${kind} found in this server's ${kind}/ directory.`
                : 'No results match your filter.'}
            </p>
          )}
          {visible.map((mod) => {
            const pct = installProgress[bareName(mod.fileName)] ?? installProgress[mod.fileName]
            const isSelected = mod.fileName === selected?.fileName
            return (
              <div
                key={mod.fileName}
                className={`hover:bg-hover relative flex shrink-0 items-center gap-3 px-3 py-2 ${
                  isSelected ? 'bg-hover' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(mod.fileName)
                    setDetailOpen(true)
                  }}
                  aria-pressed={isSelected}
                  className={`row-button grid min-w-0 flex-1 cursor-pointer items-center gap-3 bg-transparent p-0 text-left ${COLUMNS} ${
                    mod.enabled ? '' : 'text-text-muted'
                  }`}
                >
                  <ModIcon url={mod.iconUrl} size={24} />
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 font-medium">
                      <FadeText>{mod.displayName}</FadeText>
                    </span>
                    {updates[mod.fileName]?.updateAvailable && <Tag>Update</Tag>}
                    {mod.clientOnly && <ClientOnlyBadge />}
                  </span>
                  <span className="text-text-muted phone:hidden min-w-0">
                    <FadeText>{mod.versionNumber}</FadeText>
                  </span>
                  <span className="text-text-muted phone:hidden text-right">
                    {fmtBytes(mod.sizeBytes)}
                  </span>
                </button>
                <div className="relative flex w-10 justify-end">
                  <Toggle
                    label={mod.displayName}
                    checked={mod.enabled}
                    onChange={(v) => toggle(mod.fileName, v)}
                    disabled={togglingFile === mod.fileName || installing}
                  />
                </div>
                {pct !== undefined && (
                  <div className="bg-active-surface absolute inset-x-3 bottom-0 h-0.5">
                    <div
                      className="bg-text-secondary h-full"
                      // eslint-disable-next-line no-restricted-syntax -- width is a live install-progress percent
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </Panel>

      {/* On a phone what needs attention comes above the list. */}
      <div className="phone:order-first phone:w-full flex w-80 shrink-0 flex-col gap-1.5">
        {attention.length > 0 || restartCount > 0 ? (
          isPhone ? (
            // On a phone the list keeps the page; what needs attention is a page of its own.
            <>
              <button
                type="button"
                onClick={() => setAttentionOpen(true)}
                className="bg-surface flex min-h-11 cursor-pointer items-center gap-2 px-3 text-left"
              >
                <span className="flex-1 font-semibold">Needs attention</span>
                <span className="text-text-muted">{attention.length}</span>
                <Icon icon={ChevronRight} size="sm" className="text-text-faint" />
              </button>
              <DetailPane
                detail={{
                  open: attentionOpen,
                  label: 'Needs attention',
                  onBack: () => setAttentionOpen(false),
                }}
                className="flex flex-col"
              >
                {attentionPanel}
              </DetailPane>
            </>
          ) : (
            attentionPanel
          )
        ) : null}
        <ModInspector
          mod={selected}
          updateInfo={selected ? updates[selected.fileName] : undefined}
          onAbout={() => selected && openPreview(selected, 'about')}
          onChangeVersion={() => selected && openPreview(selected, 'versions')}
          onRemove={() => {
            setRemoveMod(selected)
            setRemoveOpen(true)
          }}
          detail={{
            open: detailOpen && selected?.fileName === selectedFile,
            label: selected?.displayName ?? '',
            onBack: () => setDetailOpen(false),
          }}
        />
      </div>

      <LifecycleConfirmDialog
        action={lifecycle.confirmAction}
        busy={lifecycle.busy !== null}
        onCancel={() => lifecycle.setConfirmAction(null)}
        onConfirm={lifecycle.runConfirmed}
      />

      <Dialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title={`Remove ${removeMod?.displayName ?? ''}?`}
        size="sm"
      >
        <p className="text-text-secondary m-0">The file is deleted from this server.</p>
        <DialogActions>
          <Button onClick={() => setRemoveOpen(false)}>Cancel</Button>
          <Button variant="danger" onClick={remove} disabled={removing}>
            {removing ? 'Removing…' : 'Remove'}
          </Button>
        </DialogActions>
      </Dialog>

      {previewMod && (
        <ModPreviewDialog
          open={previewOpen}
          mod={previewMod}
          initialTab={previewTab}
          updateInfo={updates[previewMod.fileName]}
          project={props.selectedProject}
          projectLoading={props.projectLoading}
          versions={props.versions}
          versionsLoading={props.versionsLoading}
          versionsError={props.versionsError}
          installing={installing}
          installError={props.installError}
          noun={kind}
          onClose={closePreview}
          onGetVersions={props.onGetVersions}
          onGetAllVersions={props.onGetAllVersions}
          onResolveDeps={props.onResolveDeps}
          onInstall={props.onInstall}
          onChangeVersion={onChangeVersion}
          onOpenInBrowser={() => props.onOpenInBrowser(previewMod)}
        />
      )}
    </>
  )
}
