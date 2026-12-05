import { useState, useEffect, useCallback } from 'react'
import type {
  InstalledMod,
  ModProject,
  ModVersion,
  ModUpdateInfo,
  ResolvedDependency,
} from './useMods'
import { isManualOnly } from './useMods'
import { DependencyDialog } from './DependencyDialog'
import { ManualDownloadLink } from './ManualDownloadLink'
import { ClientOnlyBadge } from './ClientOnlyBadge'
import { ModAboutBody } from './ModAboutBody'
import { ModIcon } from './ModIcon'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Segmented } from '../../components/ui/Segmented'
import { Tag } from '../../components/ui/Tag'
import { fmtCount, fmtBytes, relativeTime } from '../../lib/format'
import { errMsg } from '../../lib/ipc'

export type PreviewTab = 'about' | 'versions'

interface Props {
  open: boolean
  mod: InstalledMod
  initialTab?: PreviewTab
  updateInfo?: ModUpdateInfo
  // Provider data (null while loading)
  project: ModProject | null
  projectLoading: boolean
  versions: ModVersion[]
  versionsLoading: boolean
  versionsError?: string | null
  installing: boolean
  installError: string | null
  /** The noun of the page the mod can be opened in: "mods" or "plugins". */
  noun: string
  onClose: () => void
  onGetVersions: (projectId: string) => void
  onGetAllVersions: (projectId: string) => void
  onResolveDeps: (versionId: string) => Promise<ResolvedDependency[]>
  onInstall: (versionIds: string[]) => Promise<void>
  onChangeVersion: (oldFileName: string, newVersionId: string) => Promise<void>
  onOpenInBrowser: () => void
}

const TABS = [
  { value: 'about' as const, label: 'About' },
  { value: 'versions' as const, label: 'Versions' },
]

const TYPE_TONE: Record<string, string> = {
  beta: 'text-warning',
  alpha: 'text-danger',
}

export function ModPreviewDialog({
  open,
  mod,
  initialTab = 'about',
  updateInfo,
  project,
  projectLoading,
  versions,
  versionsLoading,
  versionsError,
  installing,
  installError,
  noun,
  onClose,
  onGetVersions,
  onGetAllVersions,
  onResolveDeps,
  onInstall,
  onChangeVersion,
  onOpenInBrowser,
}: Props) {
  const [tab, setTab] = useState<PreviewTab>(initialTab)
  const [showAllVersions, setShowAllVersions] = useState(false)
  const [deps, setDeps] = useState<ResolvedDependency[] | null>(null)
  const [pendingVersionId, setPendingVersionId] = useState('')
  const [pendingClientOnly, setPendingClientOnly] = useState(false)
  const [changingVersion, setChangingVersion] = useState(false)
  // The version whose Switch was clicked, from the click on. The dependency
  // walk runs first and can take seconds on a deep tree (#282), and the button
  // used to look idle all that time.
  const [switchingVersionId, setSwitchingVersionId] = useState<string | null>(null)
  const [depError, setDepError] = useState<string | null>(null)

  // A provider's mod, Modrinth's or CurseForge's: one with a project to show.
  const isRemote = mod.source !== 'local' && !!mod.projectId
  // Versions stay browsable for anything with a project, but switching needs a
  // version to switch *from*: a secondary file of a version (an EssentialsX
  // module, say) has a project and no version of its own, and "switching" it
  // would download the primary jar over a plugin that is not the same plugin.
  const canSwitchVersion = isRemote && !!mod.versionId
  const switchBusy = installing || changingVersion || switchingVersionId !== null

  useEffect(() => {
    if (open) setTab(initialTab)
  }, [open, initialTab])

  useEffect(() => {
    if (open && tab === 'versions' && isRemote && versions.length === 0 && !versionsLoading) {
      onGetVersions(mod.projectId)
    }
  }, [open, tab]) // intentional: only re-run when the tab or the dialog changes

  const handleLoadAllVersions = useCallback(() => {
    setShowAllVersions(true)
    onGetAllVersions(mod.projectId)
  }, [mod.projectId, onGetAllVersions])

  const handleVersionInstall = useCallback(
    async (versionId: string) => {
      setSwitchingVersionId(versionId)
      try {
        const resolved = await onResolveDeps(versionId)
        const nonTrivial = (resolved ?? []).filter((d) => !d.alreadyInstalled)
        const clientOnly = versions.find((v) => v.id === versionId)?.clientOnly ?? false
        if (nonTrivial.length > 0 || clientOnly) {
          setDeps(resolved ?? [])
          setDepError(null)
          setPendingVersionId(versionId)
          setPendingClientOnly(clientOnly)
          return
        }
        setChangingVersion(true)
        await onChangeVersion(mod.fileName, versionId)
        onClose()
      } catch {
        // Both calls record into installError before they rethrow, and the
        // versions tab renders it below, so there is nothing to do here except
        // stay open on the failed version.
      } finally {
        setChangingVersion(false)
        setSwitchingVersionId(null)
      }
    },
    [mod.fileName, versions, onResolveDeps, onChangeVersion, onClose],
  )

  // The dependency dialog stays open until the install lands: a failure is
  // shown in it, where the click was, and can be retried or cancelled.
  const handleDepConfirm = useCallback(
    async (versionIds: string[]) => {
      setDepError(null)
      setChangingVersion(true)
      try {
        await onInstall(versionIds)
        setDeps(null)
        onClose()
      } catch (e: unknown) {
        setDepError(errMsg(e))
      } finally {
        setChangingVersion(false)
      }
    },
    [onInstall, onClose],
  )

  const title = project?.title || mod.displayName
  const meta = [
    project?.author && `by ${project.author}`,
    project && project.downloads > 0 && `${fmtCount(project.downloads)} downloads`,
    project && project.follows > 0 && `${fmtCount(project.follows)} follows`,
    mod.versionNumber && `v${mod.versionNumber}`,
  ].filter(Boolean)

  return (
    <>
      <Dialog open={open} onClose={onClose} title={title} layer="z-modal">
        <div className="flex items-center gap-3">
          <ModIcon url={mod.iconUrl || project?.iconUrl} size={32} />
          <span className="text-text-muted min-w-0 flex-1 truncate">{meta.join(' · ')}</span>
          {isRemote && (
            <Button
              onClick={() => {
                onOpenInBrowser()
                onClose()
              }}
            >
              Open in Find {noun}
            </Button>
          )}
        </div>

        {isRemote && <Segmented options={TABS} value={tab} onChange={setTab} label="Mod" />}

        {/* A fixed height, so the frame does not resize when the provider's content finishes loading. */}
        <div className="h-[min(360px,calc(100vh-420px))] min-h-40 overflow-y-auto">
          {tab === 'about' || !isRemote ? (
            <ModAboutBody
              body={project?.body || ''}
              description={project?.description || ''}
              loading={projectLoading}
            />
          ) : (
            <div className="flex flex-col">
              {/* Above the list rather than inside it: a failure that lands here
                  must be visible whether the list is empty, loading or full. */}
              {installError && <p className="text-danger m-0 pb-2">{installError}</p>}
              {!canSwitchVersion && (
                <p className="text-text-muted m-0 pb-2">
                  This jar is one of a release{'’'}s extra files rather than the release itself, so
                  there is no version to switch it to.
                </p>
              )}
              {versionsLoading ? (
                <p className="text-text-muted m-0">Loading versions…</p>
              ) : versionsError ? (
                <p className="text-danger m-0">Could not load versions: {versionsError}</p>
              ) : versions.length === 0 ? (
                <p className="text-text-muted m-0">
                  No versions match this server{'’'}s Minecraft version and loader.
                </p>
              ) : (
                versions.map((v) => {
                  const isCurrent = v.id === mod.versionId
                  const isLatest =
                    updateInfo?.updateAvailable && v.id === updateInfo.latestVersionId
                  return (
                    <div
                      key={v.id}
                      className={`flex items-center gap-3 py-2 ${isCurrent ? 'bg-hover -mx-3 px-3' : ''}`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{v.versionNumber}</span>
                          <span className={TYPE_TONE[v.versionType] ?? 'text-text-muted'}>
                            {v.versionType}
                          </span>
                          {v.clientOnly && <ClientOnlyBadge />}
                          {isCurrent && <Tag>Installed</Tag>}
                          {isLatest && !isCurrent && <Tag>Latest</Tag>}
                        </div>
                        <div className="text-text-muted text-xs">
                          {v.gameVersions.slice(0, 3).join(', ')}
                          {v.gameVersions.length > 3 ? ` +${v.gameVersions.length - 3}` : ''}
                          {v.fileSize ? ` · ${fmtBytes(v.fileSize)}` : ''}
                          {v.datePublished ? ` · ${relativeTime(v.datePublished)}` : ''}
                        </div>
                      </div>
                      {!isCurrent && canSwitchVersion && isManualOnly(v) && (
                        <ManualDownloadLink url={v.pageUrl} label="Download" />
                      )}
                      {!isCurrent && canSwitchVersion && !isManualOnly(v) && (
                        <Button
                          size="sm"
                          onClick={() => handleVersionInstall(v.id)}
                          disabled={switchBusy}
                        >
                          {installing || changingVersion || switchingVersionId === v.id
                            ? '…'
                            : 'Switch'}
                        </Button>
                      )}
                    </div>
                  )
                })
              )}
              {/* Not gated on there being versions to widen: an empty filtered
                  list is exactly when someone needs the unfiltered one, and
                  hiding the button left no way out of a server described with
                  the wrong Minecraft version. */}
              {!showAllVersions && !versionsLoading && (
                <button
                  type="button"
                  onClick={handleLoadAllVersions}
                  className="text-text-muted hover:text-text-secondary mt-2 cursor-pointer self-start bg-transparent p-0 transition-colors"
                >
                  Show all versions
                </button>
              )}
            </div>
          )}
        </div>
      </Dialog>
      <DependencyDialog
        primaryVersionId={pendingVersionId}
        dependencies={deps}
        clientOnly={pendingClientOnly}
        onConfirm={handleDepConfirm}
        onCancel={() => setDeps(null)}
        busy={changingVersion}
        error={depError}
      />
    </>
  )
}
