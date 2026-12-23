import { useState, useEffect } from 'react'
import type { ModProject, ModVersion, ResolvedDependency } from './useMods'
import { isConfirmInstallError, isManualDownloadError, isManualOnly } from './useMods'
import { ManualDownloadLink } from './ManualDownloadLink'
import { MANUAL_DOWNLOAD_REASON, openPage } from './manualDownload'
import { ClientOnlyBadge } from './ClientOnlyBadge'
import { DependencyDialog } from './DependencyDialog'
import { ContentCard } from './ContentCard'
import { ModAboutBody } from './ModAboutBody'
import { fmtCount, fmtBytes, relativeTime } from '../../lib/format'
import { errMsg } from '../../lib/ipc'
import { Button } from '../../components/ui/Button'
import {
  Field,
  Fields,
  GroupHeading,
  Inspector,
  InspectorActions,
  InspectorTitle,
} from '../../components/ui/Inspector'
import { Segmented } from '../../components/ui/Segmented'
import { ModIcon } from './ModIcon'

interface Props {
  project: ModProject
  projectLoading: boolean
  versions: ModVersion[]
  versionsLoading: boolean
  versionsError?: string | null
  installing: boolean
  installError: string | null
  moreByAuthorProjects: ModProject[]
  onGetVersions: (projectId: string) => void
  onGetAllVersions: (projectId: string) => void
  onResolveDeps: (versionId: string) => Promise<ResolvedDependency[]>
  onInstall: (versionIds: string[]) => Promise<void>
  onInstallLatest: (projectId: string) => Promise<void>
  onClose: () => void
  onSelectProject: (project: ModProject) => void
  installedProjectIds?: Set<string>
}

type DetailTab = 'about' | 'gallery' | 'versions'

const TABS = [
  { value: 'about' as const, label: 'About' },
  { value: 'gallery' as const, label: 'Gallery' },
  { value: 'versions' as const, label: 'Versions' },
]

export function ContentDetailPanel({
  project,
  projectLoading,
  versions,
  versionsLoading,
  versionsError,
  installing,
  installError,
  moreByAuthorProjects,
  // onResolveDeps is unused here: dependency resolution now surfaces via the
  // isConfirmInstallError thrown from onInstall/onInstallLatest below. Left in
  // Props for caller compatibility.
  onGetVersions,
  onGetAllVersions,
  onResolveDeps: _onResolveDeps,
  onInstall,
  onInstallLatest,
  onClose,
  onSelectProject,
  installedProjectIds,
}: Props) {
  const [tab, setTab] = useState<DetailTab>('about')
  const [galleryIdx, setGalleryIdx] = useState(0)
  const [showAllVersions, setShowAllVersions] = useState(false)
  const [deps, setDeps] = useState<ResolvedDependency[] | null>(null)
  const [pendingVersionId, setPendingVersionId] = useState('')
  const [pendingClientOnly, setPendingClientOnly] = useState(false)
  const [installing2, setInstalling2] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [depError, setDepError] = useState<string | null>(null)
  const [manualUrl, setManualUrl] = useState<string | null>(null)
  const manual = project.manualDownload && !!project.pageUrl

  useEffect(() => {
    setTab('about')
    setGalleryIdx(0)
    setShowAllVersions(false)
    setDeps(null)
    setActionError(null)
    setDepError(null)
    setManualUrl(null)
  }, [project.id])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // Load compatible versions when tab switches to versions
  useEffect(() => {
    if (tab === 'versions' && versions.length === 0 && !versionsLoading) {
      onGetVersions(project.id)
    }
  }, [tab]) // intentionally omit stable refs

  const handleInstallClick = async () => {
    if (manual) {
      openPage(project.pageUrl)
      return
    }
    setActionError(null)
    setManualUrl(null)
    setInstalling2(true)
    try {
      await onInstallLatest(project.id)
    } catch (e: unknown) {
      if (isConfirmInstallError(e)) {
        setDeps(e.deps)
        setPendingVersionId(e.versionId)
        setPendingClientOnly(e.clientOnly)
        setDepError(null)
      } else if (isManualDownloadError(e)) {
        setManualUrl(e.pageUrl)
      } else {
        setActionError(errMsg(e))
      }
    } finally {
      setInstalling2(false)
    }
  }

  // The dialog stays open until the install lands: a failure is shown in it
  // and can be retried, rather than closing the dialog on a failure nobody saw.
  const handleDepConfirm = async (versionIds: string[]) => {
    setDepError(null)
    setInstalling2(true)
    try {
      await onInstall(versionIds)
      setDeps(null)
    } catch (e: unknown) {
      setDepError(errMsg(e))
    } finally {
      setInstalling2(false)
    }
  }

  // A version row installs that exact version, without the dependency pass
  // installLatest makes, so a client-only one asks here instead.
  const handleVersionInstall = async (v: ModVersion) => {
    if (v.clientOnly) {
      setDeps([])
      setDepError(null)
      setPendingVersionId(v.id)
      setPendingClientOnly(true)
      return
    }
    setActionError(null)
    setInstalling2(true)
    try {
      await onInstall([v.id])
    } catch (e: unknown) {
      // Shown with the Install button, which is above the tabs and so on
      // screen whichever one the row was clicked from.
      setActionError(errMsg(e))
    } finally {
      setInstalling2(false)
    }
  }

  const isInstalling = installing || installing2
  // This panel's own failure first: it is the one the click that just happened
  // produced. The hook's installError covers an install the card grid started.
  const shownError = actionError ?? installError

  return (
    // Mounted only while a result is picked, so on a phone it is open whenever it exists.
    <Inspector detail={{ open: true, label: project.title, onBack: onClose }}>
      <DependencyDialog
        primaryVersionId={pendingVersionId}
        dependencies={deps}
        clientOnly={pendingClientOnly}
        onConfirm={handleDepConfirm}
        onCancel={() => setDeps(null)}
        busy={isInstalling}
        error={depError}
      />

      <div className="flex min-w-0 items-center gap-3">
        <ModIcon url={project.iconUrl} size={48} />
        <div className="min-w-0 flex-1">
          <InspectorTitle sub={project.author ? `by ${project.author}` : undefined}>
            {project.title}
          </InspectorTitle>
        </div>
      </div>
      {project.clientOnly && (
        <div>
          <ClientOnlyBadge />
        </div>
      )}

      <Fields>
        {project.downloads > 0 && <Field label="Downloads">{fmtCount(project.downloads)}</Field>}
        {project.follows > 0 && <Field label="Follows">{fmtCount(project.follows)}</Field>}
        {project.dateModified && (
          <Field label="Updated">{relativeTime(project.dateModified)}</Field>
        )}
        {(project.categories?.length ?? 0) > 0 && (
          <Field label="Categories">{project.categories.join(', ')}</Field>
        )}
      </Fields>

      <Segmented options={TABS} value={tab} onChange={setTab} label="Project" />

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'about' && (
          <>
            <ModAboutBody
              body={project.body}
              description={project.description}
              loading={projectLoading}
            />
            {moreByAuthorProjects.length > 0 && (
              <div className="mt-4 flex flex-col">
                <GroupHeading>More by {project.author}</GroupHeading>
                {moreByAuthorProjects.map((p) => (
                  <ContentCard
                    key={p.id}
                    compact
                    project={p}
                    installing={isInstalling}
                    alreadyInstalled={installedProjectIds?.has(p.id)}
                    onClick={() => onSelectProject(p)}
                    onInstallLatest={onInstallLatest}
                    onInstall={onInstall}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'gallery' &&
          (project.gallery && project.gallery.length > 0 ? (
            <div className="flex flex-col gap-3">
              <img
                src={project.gallery[galleryIdx]?.url}
                alt={project.gallery[galleryIdx]?.title ?? ''}
                className="max-h-56 w-full object-contain"
              />
              {project.gallery.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {project.gallery.map((img, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setGalleryIdx(i)}
                      aria-label={`Image ${i + 1}`}
                      className={`size-11 cursor-pointer overflow-hidden bg-transparent p-0 transition-opacity ${
                        i === galleryIdx ? 'opacity-100' : 'opacity-50 hover:opacity-80'
                      }`}
                    >
                      <img src={img.url} alt="" className="size-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-text-muted m-0">No gallery images.</p>
          ))}

        {tab === 'versions' && (
          <div className="flex flex-col">
            {versionsLoading && <p className="text-text-muted m-0">Loading versions…</p>}
            {!versionsLoading && versionsError && (
              <p className="text-danger m-0">Could not load versions: {versionsError}</p>
            )}
            {!versionsLoading && !versionsError && versions.length === 0 && (
              <p className="text-text-muted m-0">
                No versions match this server{'\u2019'}s Minecraft version and loader.
              </p>
            )}
            {versions.map((v) => (
              <VersionRow
                key={v.id}
                version={v}
                onInstall={() => handleVersionInstall(v)}
                installing={isInstalling}
              />
            ))}
            {/* Not gated on there being versions to widen: an empty filtered
                list is exactly when someone needs to see the unfiltered one,
                and hiding the button there left no way out of a server
                described with the wrong Minecraft version. */}
            {!showAllVersions && !versionsLoading && (
              <button
                type="button"
                onClick={() => {
                  setShowAllVersions(true)
                  onGetAllVersions(project.id)
                }}
                className="text-text-muted hover:text-text-secondary mt-2 cursor-pointer self-start bg-transparent p-0 transition-colors"
              >
                Show all versions
              </button>
            )}
          </div>
        )}
      </div>

      <InspectorActions>
        {manualUrl && <ManualDownloadLink url={manualUrl} />}
        {shownError && (
          <p role="alert" className="text-danger m-0">
            {shownError}
          </p>
        )}
        <Button
          size="lg"
          onClick={handleInstallClick}
          disabled={isInstalling && !manual}
          aria-label={manual ? `Download on CurseForge. ${MANUAL_DOWNLOAD_REASON}` : undefined}
        >
          {manual ? 'Download on CurseForge' : isInstalling ? 'Installing…' : 'Install'}
        </Button>
      </InspectorActions>
    </Inspector>
  )
}

function VersionRow({
  version,
  onInstall,
  installing,
}: {
  version: ModVersion
  onInstall: () => void
  installing: boolean
}) {
  const tone =
    version.versionType === 'beta'
      ? 'text-warning'
      : version.versionType === 'alpha'
        ? 'text-danger'
        : 'text-text-muted'

  return (
    <div className="flex items-start gap-2 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span>{version.versionNumber}</span>
          <span className={tone}>{version.versionType}</span>
          {version.clientOnly && <ClientOnlyBadge />}
        </div>
        <div className="text-text-muted text-xs">
          {version.gameVersions?.slice(0, 3).join(', ')}
          {(version.gameVersions?.length ?? 0) > 3 ? '…' : ''}
          {version.fileSize ? ' · ' + fmtBytes(version.fileSize) : ''}
          {version.datePublished ? ' · ' + relativeTime(version.datePublished) : ''}
        </div>
      </div>
      {isManualOnly(version) ? (
        <ManualDownloadLink url={version.pageUrl} label="Download" />
      ) : (
        <Button size="sm" onClick={onInstall} disabled={installing}>
          Install
        </Button>
      )}
    </div>
  )
}
