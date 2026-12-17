// aislop-ignore-file code-quality/duplicate-block -- #313
import { useState } from 'react'
import type { useMods, InstalledMod } from './useMods'
import { InstalledPanel } from './InstalledPanel'
import { BrowsePanel } from './BrowsePanel'
import { PackPanel } from './PackPanel'
import { usePackSync } from './usePackSync'
import { modToProject } from './modToProject'
import { Page } from '../../components/ui/Panel'
import { useProcessesStore } from '../../stores/useProcessesStore'
import { errMsg, isRemoteBrowser } from '../../lib/ipc'

// The Plugins tile's maximized face: the library and the Modrinth browser.
// Behind `lazy()` in `index.tsx`, with everything it pulls in, because the
// canvas face no longer needs any of it; warmed by `lib/prefetch.ts`.

type ModsView = 'library' | 'browse' | 'pack'

export function ModsLibrary({
  serverId,
  mods,
  running,
  kind,
}: {
  serverId: string
  mods: ReturnType<typeof useMods>
  running: boolean
  kind: 'mods' | 'plugins'
}) {
  const [view, setView] = useState<ModsView>('library')
  const [refreshing, setRefreshing] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const modProcess = useProcessesStore((s) => s.processes['mod:' + serverId])
  const sync = usePackSync(serverId)

  function openBrowse() {
    setAddError(null)
    setView('browse')
    mods.clearProject()
  }

  function openLibrary() {
    setView('library')
    mods.clearProject()
  }

  // Not mods.installError: that is the browse flow's, and it renders only in the
  // panels, so a failed Add Files would be on screen nowhere. This sits under
  // the header the button is in.
  async function handleAddFiles() {
    setAddError(null)
    try {
      await mods.installLocal()
    } catch (e: unknown) {
      setAddError(errMsg(e))
    }
  }

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await mods.refreshInstalled()
      await mods.checkUpdates()
    } finally {
      setRefreshing(false)
    }
  }

  function openInBrowser(mod: InstalledMod) {
    if (!mod.projectId) return
    // Switch to browse on the mod's own source, then select the project to
    // open the detail panel.
    setView('browse')
    mods.setSource(mod.provider === 'curseforge' ? 'curseforge' : 'modrinth')
    mods.selectProject(modToProject(mod))
  }

  return (
    <div className="relative h-full">
      {modProcess?.status === 'running' && (
        <div className="bg-active-surface absolute inset-x-0 top-0 z-[1] h-0.5">
          <div
            className="bg-text-secondary h-full transition-[width] duration-300"
            // eslint-disable-next-line no-restricted-syntax -- width is a live download-progress percent
            style={{ width: `${modProcess.percent}%` }}
          />
        </div>
      )}
      <Page>
        {view === 'pack' ? (
          <PackPanel sync={sync} onBack={openLibrary} />
        ) : view === 'library' ? (
          <InstalledPanel
            serverId={serverId}
            mods={mods.installed}
            loading={mods.installedLoading}
            error={mods.installedError}
            installProgress={mods.installProgress}
            installing={mods.installing}
            serverRunning={running}
            kind={kind}
            updates={mods.updates}
            onSetEnabled={mods.setEnabled}
            onUninstall={mods.uninstall}
            onChangeVersion={mods.changeVersion}
            selectedProject={mods.selectedProject}
            projectLoading={mods.projectLoading}
            versions={mods.versions}
            versionsLoading={mods.versionsLoading}
            versionsError={mods.versionsError}
            installError={mods.installError}
            onSelectProject={(mod) => mods.selectProject(modToProject(mod))}
            onClearProject={mods.clearProject}
            onGetVersions={mods.getVersions}
            onGetAllVersions={mods.getAllVersions}
            onResolveDeps={mods.resolveDeps}
            onInstall={mods.install}
            onOpenInBrowser={openInBrowser}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            onFind={openBrowse}
            onPack={kind === 'mods' ? () => setView('pack') : undefined}
            onAddFiles={isRemoteBrowser() ? undefined : handleAddFiles}
            addError={addError}
          />
        ) : (
          <BrowsePanel
            kind={kind}
            onBack={openLibrary}
            results={mods.searchResults}
            total={mods.searchTotal}
            offset={mods.searchOffset}
            loading={mods.searchLoading}
            error={mods.searchError}
            categories={mods.categories}
            source={mods.source}
            onSourceChange={mods.setSource}
            curseForge={mods.curseForge}
            selectedProject={mods.selectedProject}
            projectLoading={mods.projectLoading}
            versions={mods.versions}
            versionsLoading={mods.versionsLoading}
            versionsError={mods.versionsError}
            installing={mods.installing}
            installError={mods.installError}
            onSearch={mods.search}
            onSelectProject={mods.selectProject}
            onClearProject={mods.clearProject}
            onGetVersions={mods.getVersions}
            onGetAllVersions={mods.getAllVersions}
            onResolveDeps={mods.resolveDeps}
            onInstall={mods.install}
            onInstallLatest={mods.installLatest}
            moreByAuthor={mods.moreByAuthor}
            installedProjectIds={new Set(mods.installed.map((m) => m.projectId).filter(Boolean))}
          />
        )}
      </Page>
    </div>
  )
}
