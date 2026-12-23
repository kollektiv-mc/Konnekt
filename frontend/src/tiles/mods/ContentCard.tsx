import { useState } from 'react'
import type { ModProject, ResolvedDependency } from './useMods'
import { isConfirmInstallError, isManualDownloadError } from './useMods'
import { DependencyDialog } from './DependencyDialog'
import { ManualDownloadLink } from './ManualDownloadLink'
import { MANUAL_DOWNLOAD_REASON, openPage } from './manualDownload'
import { ClientOnlyBadge } from './ClientOnlyBadge'
import { fmtCount, relativeTime } from '../../lib/format'
import { errMsg } from '../../lib/ipc'
import { Button } from '../../components/ui/Button'
import { FadeText } from '../../components/ui/FadeText'
import { ModIcon } from './ModIcon'

interface ContentCardProps {
  project: ModProject
  selected?: boolean
  installing?: boolean
  alreadyInstalled?: boolean
  /** The short row of a side list: icon, name and the button. */
  compact?: boolean
  onClick: () => void
  onInstallLatest: (projectId: string) => Promise<void>
  onInstall: (versionIds: string[]) => Promise<void>
}

export function ContentCard({
  project,
  selected,
  installing,
  alreadyInstalled,
  compact,
  onClick,
  onInstallLatest,
  onInstall,
}: ContentCardProps) {
  const [quickInstalling, setQuickInstalling] = useState(false)
  const [done, setDone] = useState(false)
  const [deps, setDeps] = useState<ResolvedDependency[] | null>(null)
  const [pendingVersionId, setPendingVersionId] = useState('')
  const [pendingClientOnly, setPendingClientOnly] = useState(false)
  // Why the last install from this card failed, shown on the card itself: the
  // hook's installError reaches only the detail panel, and only when it is open.
  const [installError, setInstallError] = useState<string | null>(null)
  const [depError, setDepError] = useState<string | null>(null)
  // Set when the newest file turned out to be one Konnekt may not download,
  // though the project as a whole allows it.
  const [manualUrl, setManualUrl] = useState<string | null>(null)
  // The author turned off downloads in other apps for the whole project, so
  // the + opens its page rather than installing.
  const manual = project.manualDownload && !!project.pageUrl

  const busy = quickInstalling || installing
  // done = just installed → treat same as installed (grey dim +, no checkmark)
  const showGrey = alreadyInstalled || done

  const handleQuickInstall = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (manual) {
      openPage(project.pageUrl)
      return
    }
    if (busy || alreadyInstalled) return
    setInstallError(null)
    setManualUrl(null)
    setQuickInstalling(true)
    try {
      await onInstallLatest(project.id)
      setDone(true)
      setTimeout(() => setDone(false), 2500)
    } catch (err: unknown) {
      if (isConfirmInstallError(err)) {
        setDeps(err.deps)
        setPendingVersionId(err.versionId)
        setPendingClientOnly(err.clientOnly)
        setDepError(null)
      } else if (isManualDownloadError(err)) {
        setManualUrl(err.pageUrl)
      } else {
        setInstallError(errMsg(err))
      }
    } finally {
      setQuickInstalling(false)
    }
  }

  // The dialog stays open until the install lands: a failure is shown in it
  // and can be retried, rather than closing the dialog on a failure nobody saw.
  const handleDepConfirm = async (versionIds: string[]) => {
    setDepError(null)
    setQuickInstalling(true)
    try {
      await onInstall(versionIds)
      setDeps(null)
      setDone(true)
      setTimeout(() => setDone(false), 2500)
    } catch (err: unknown) {
      setDepError(errMsg(err))
    } finally {
      setQuickInstalling(false)
    }
  }

  const label = manual
    ? `Download on CurseForge. ${MANUAL_DOWNLOAD_REASON}`
    : showGrey
      ? 'Already installed'
      : done
        ? 'Installed!'
        : 'Install latest version'
  const COLUMNS = compact
    ? 'grid-cols-[24px_minmax(0,1fr)]'
    : 'grid-cols-[32px_minmax(0,1fr)_90px_90px] phone:grid-cols-[32px_minmax(0,1fr)]'

  return (
    <>
      <DependencyDialog
        primaryVersionId={pendingVersionId}
        dependencies={deps}
        clientOnly={pendingClientOnly}
        onConfirm={handleDepConfirm}
        onCancel={() => setDeps(null)}
        busy={quickInstalling}
        error={depError}
      />
      <div
        className={`hover:bg-hover relative flex shrink-0 items-center gap-3 px-3 py-2 ${
          selected ? 'bg-hover' : ''
        }`}
      >
        <button
          type="button"
          onClick={onClick}
          aria-pressed={selected}
          className={`row-button grid min-w-0 flex-1 cursor-pointer items-center gap-3 bg-transparent p-0 text-left ${COLUMNS}`}
        >
          <ModIcon url={project.iconUrl} size={compact ? 24 : 32} />
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 font-medium">
                <FadeText>{project.title}</FadeText>
              </span>
              {project.clientOnly && <ClientOnlyBadge />}
            </span>
            {!compact && (
              <span className="text-text-muted">
                <FadeText>{project.description}</FadeText>
              </span>
            )}
          </span>
          {!compact && (
            <>
              <span className="text-text-muted phone:hidden text-right">
                {project.downloads > 0 ? fmtCount(project.downloads) : ''}
              </span>
              <span className="text-text-muted phone:hidden text-right">
                {project.dateModified ? relativeTime(project.dateModified) : ''}
              </span>
            </>
          )}
        </button>
        <div className="phone:w-auto relative flex w-24 justify-end">
          <Button
            variant="quiet"
            size="sm"
            onClick={handleQuickInstall}
            disabled={!manual && (busy || alreadyInstalled)}
            aria-label={label}
          >
            {quickInstalling ? '…' : manual ? 'Download' : showGrey ? 'Installed' : 'Install'}
          </Button>
        </div>
      </div>
      {(installError || manualUrl) && (
        <div className="flex flex-col gap-1 px-3 pb-2 pl-[60px]">
          {installError && (
            <p role="alert" className="text-danger m-0">
              {installError}
            </p>
          )}
          {manualUrl && <ManualDownloadLink url={manualUrl} className="self-start" />}
        </div>
      )}
    </>
  )
}
