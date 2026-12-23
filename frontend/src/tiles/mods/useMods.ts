import { useEffect, useState, useCallback } from 'react'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import {
  ModSearch,
  ModGetProject,
  ModGetVersions,
  ModGetAllVersions,
  ModResolveDependencies,
  ModInstall,
  ModListInstalled,
  ModSetEnabled,
  ModUninstall,
  ModMoreByAuthor,
  ModCheckUpdates,
  ModInstallLocal,
  ModRescan,
} from '../../../wailsjs/go/main/App'
import { models } from '../../../wailsjs/go/models'
import { EVENTS } from '../../lib/constants'
import { errMsg, readOr } from '../../lib/ipc'
import { useModSource, type CurseForgeStatus, type ModSource } from './useModSource'

export type ModProject = models.ModProject
export type ModVersion = models.ModVersion
export type ModSearchResult = models.ModSearchResult
export type ResolvedDependency = models.ResolvedDependency
export type InstalledMod = models.InstalledMod
export type { CurseForgeStatus, ModSource } from './useModSource'

/** A file Konnekt may not download: its CurseForge author turned off
 *  downloads in other apps, so the only install is by hand from its page. */
export function isManualOnly(v: Pick<ModVersion, 'fileUrl' | 'pageUrl'>): boolean {
  return !v.fileUrl && !!v.pageUrl
}

// Thrown by installLatest when the newest file can only be fetched by hand.
// The caller catches it and shows the link instead of an error.
export class ManualDownloadError extends Error {
  readonly pageUrl: string
  constructor(pageUrl: string) {
    super('Download by hand from CurseForge')
    this.pageUrl = pageUrl
  }
}

export function isManualDownloadError(e: unknown): e is ManualDownloadError {
  return e instanceof ManualDownloadError
}

// Thrown by installLatest when the install needs a yes from the user first:
// dependencies to choose, or a version that will not load on a dedicated
// server. The caller catches it and opens DependencyDialog with both.
export class ConfirmInstallError extends Error {
  readonly deps: ResolvedDependency[]
  readonly versionId: string
  readonly clientOnly: boolean
  constructor(deps: ResolvedDependency[], versionId: string, clientOnly: boolean) {
    super('Install needs confirmation')
    this.deps = deps
    this.versionId = versionId
    this.clientOnly = clientOnly
  }
}

export function isConfirmInstallError(e: unknown): e is ConfirmInstallError {
  return e instanceof ConfirmInstallError
}

// Aliased, not redeclared: this was a hand-written copy of a Go struct, and
// the `as Record<string, ModUpdateInfo>` cast below hid the fact that the
// binding's own return type had silently degraded to `any`.
export type ModUpdateInfo = models.ModUpdateInfo

export interface InstallProgress {
  [fileName: string]: number // 0–100
}

interface ModsState {
  // Installed panel
  installed: InstalledMod[]
  installedLoading: boolean
  installedError: string | null
  refreshInstalled: () => Promise<void>
  setEnabled: (fileName: string, enabled: boolean) => Promise<void>
  uninstall: (fileName: string) => Promise<void>
  installLocal: () => Promise<void>
  changeVersion: (oldFileName: string, newVersionId: string) => Promise<void>

  // Update checks
  updates: Record<string, ModUpdateInfo>
  checkUpdates: () => Promise<void>

  // Browse panel
  source: ModSource
  setSource: (source: ModSource) => void
  // Null until the first answer. CurseForge needs an API key, and the panel
  // says so instead of searching when there is none.
  curseForge: CurseForgeStatus | null
  searchResults: ModProject[]
  searchTotal: number
  searchOffset: number
  searchLoading: boolean
  searchError: string | null
  search: (query: string, categories: string[], offset?: number, sort?: string) => Promise<void>

  // Categories
  categories: string[]

  // Project detail
  selectedProject: ModProject | null
  projectLoading: boolean
  selectProject: (hit: ModProject) => Promise<void>
  clearProject: () => void

  // Versions
  versions: ModVersion[]
  versionsLoading: boolean
  versionsError: string | null
  getVersions: (projectId: string) => Promise<void>
  getAllVersions: (projectId: string) => Promise<void>

  // Dependency resolution
  resolveDeps: (versionId: string) => Promise<ResolvedDependency[]>

  // Install
  install: (versionIds: string[]) => Promise<void>
  installLatest: (projectId: string) => Promise<void>
  installProgress: InstallProgress
  installing: boolean
  installError: string | null

  // More by author
  moreByAuthor: (username: string, excludeProjectId: string) => Promise<ModProject[]>
}

export function useMods(serverId: string): ModsState {
  const [installed, setInstalled] = useState<InstalledMod[]>([])
  const [installedLoading, setInstalledLoading] = useState(false)
  const [installedError, setInstalledError] = useState<string | null>(null)
  const [updates, setUpdates] = useState<Record<string, ModUpdateInfo>>({})

  const [searchResults, setSearchResults] = useState<ModProject[]>([])
  const [searchTotal, setSearchTotal] = useState(0)
  const [searchOffset, setSearchOffset] = useState(0)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)

  const { source, setSource: setSourceState, curseForge, categories } = useModSource(serverId)

  const [selectedProject, setSelectedProject] = useState<ModProject | null>(null)
  const [projectLoading, setProjectLoading] = useState(false)

  const [versions, setVersions] = useState<ModVersion[]>([])
  const [versionsLoading, setVersionsLoading] = useState(false)
  const [versionsError, setVersionsError] = useState<string | null>(null)

  const [installProgress, setInstallProgress] = useState<InstallProgress>({})
  const [installing, setInstalling] = useState(false)
  const [installError, setInstallError] = useState<string | null>(null)

  const refreshInstalled = useCallback(
    async (silent = false) => {
      if (!serverId) return
      if (!silent) setInstalledLoading(true)
      setInstalledError(null)
      try {
        const result = ((await ModListInstalled(serverId)) as InstalledMod[]) ?? []
        // Sort by installedAt desc (newest first); unknowns (0) sink to bottom
        result.sort((a, b) => {
          if (a.installedAt === 0 && b.installedAt === 0) return 0
          if (a.installedAt === 0) return 1
          if (b.installedAt === 0) return -1
          return b.installedAt - a.installedAt
        })
        setInstalled(result)
      } catch (e) {
        setInstalledError(errMsg(e))
      } finally {
        if (!silent) setInstalledLoading(false)
      }
    },
    [serverId],
  )

  const checkUpdates = useCallback(async () => {
    try {
      // The binding returns a flat list, each entry naming its own file; the
      // tile looks entries up by file name, so index it once here rather than
      // scanning per rendered row. See models.ModUpdateInfo for why the Go side
      // cannot just return a map.
      const result = await ModCheckUpdates(serverId)
      setUpdates(Object.fromEntries((result ?? []).map((u) => [u.fileName, u])))
    } catch {
      // best-effort; UI degrades gracefully (no dots shown)
    }
  }, [serverId])

  // Initial load + event-driven refresh. Not polled from here: modservice.go
  // emits mod:changed on enable/disable and uninstall, mod:installed plus
  // mod:changed on install, and mod:changed again when its folder scan finds a
  // file that arrived from outside the app — so every path that alters the
  // installed set reaches this listener. This mount fetch handles remounts.
  useEffect(() => {
    refreshInstalled().then(() => checkUpdates())

    let offChanged: (() => void) | undefined
    let offInstalled: (() => void) | undefined
    let offProgress: (() => void) | undefined
    try {
      offChanged = EventsOn(EVENTS.MOD_CHANGED, (d?: { serverID?: string }) => {
        if (!d?.serverID || d.serverID === serverId) refreshInstalled(true)
      })
      offInstalled = EventsOn(EVENTS.MOD_INSTALLED, (d?: { serverID?: string }) => {
        if (!d?.serverID || d.serverID === serverId) refreshInstalled(true)
      })
      offProgress = EventsOn(
        EVENTS.MOD_INSTALL_PROGRESS,
        (d?: { serverID?: string; fileName?: string; percent?: number }) => {
          if (d?.serverID === serverId && d.fileName) {
            setInstallProgress((prev) => ({ ...prev, [d.fileName!]: d.percent ?? 0 }))
          }
        },
      )
    } catch {
      /* Wails runtime unavailable in dev without backend */
    }

    return () => {
      offChanged?.()
      offInstalled?.()
      offProgress?.()
    }
  }, [serverId, refreshInstalled])

  // A jar copied into mods/ or plugins/ from a file manager announces itself to
  // nobody: there is no install to emit an event, so the list above would not
  // know it exists until the tile remounted. Asking the backend to look covers
  // the two moments that matter — opening the tile, and tabbing back after
  // dropping the file in. It emits mod:changed when something moved, so the
  // listener above stays the one place that re-reads.
  //
  // The backend also scans on its own 30s timer for the case where Konnekt
  // already had focus; this is only the responsive half.
  useEffect(() => {
    if (!serverId) return
    const rescan = () => {
      // readOr, not a trailing .catch(): with no Wails bridge the generated
      // binding dereferences window.go and throws *before a promise exists*, so
      // a .catch() would be attached to nothing and the throw would escape this
      // effect to the app's ErrorBoundary (lib/ipc.ts, #184). Awaiting inside
      // readOr turns it into a rejection, which is right for both cases anyway:
      // a rescan is a refresh, and failing one costs freshness and nothing else.
      // The next focus tries again.
      void readOr(() => ModRescan(serverId), undefined)
    }
    rescan()
    window.addEventListener('focus', rescan)
    return () => window.removeEventListener('focus', rescan)
  }, [serverId])

  const search = useCallback(
    async (query: string, cats: string[], offset = 0, sort = '') => {
      setSearchLoading(true)
      setSearchError(null)
      setSearchOffset(offset)
      try {
        const result = await ModSearch(serverId, query, offset, cats, sort, source)
        setSearchResults(result?.hits ?? [])
        setSearchTotal(result?.total ?? 0)
      } catch (e) {
        setSearchError(errMsg(e))
        setSearchResults([])
      } finally {
        setSearchLoading(false)
      }
    },
    [serverId, source],
  )

  const selectProject = useCallback(async (hit: ModProject) => {
    // Show the hit data immediately (icon, title, downloads, etc.) while the full
    // detail (body, gallery) loads in the background.
    setSelectedProject(hit)
    setProjectLoading(true)
    try {
      const proj = (await ModGetProject(hit.id)) as ModProject
      // Merge: use detail data but fall back to hit fields for anything the
      // detail endpoint doesn't return (e.g. follows from search hits).
      setSelectedProject(
        models.ModProject.createFrom({
          ...hit,
          ...proj,
          follows: proj.follows || hit.follows,
          dateModified: proj.dateModified || hit.dateModified,
          author: proj.author || hit.author,
        }),
      )
    } finally {
      setProjectLoading(false)
    }
  }, [])

  const clearProject = useCallback(() => {
    setSelectedProject(null)
    setVersions([])
    setVersionsError(null)
  }, [])

  const setSource = useCallback(
    (next: ModSource) => {
      setSourceState(next)
      setSearchResults([])
      setSearchTotal(0)
      setSearchError(null)
      clearProject()
    },
    [setSourceState, clearProject],
  )

  // A rejection here used to leave `versions` empty with nothing else changed,
  // so a failed call and a mod with no build for this server rendered as the
  // same "No compatible versions found." — and the rejection escaped unhandled.
  // They are different answers and the panel has to be able to tell them apart.
  const getVersions = useCallback(
    async (projectId: string) => {
      setVersionsLoading(true)
      setVersionsError(null)
      try {
        const v = (await ModGetVersions(serverId, projectId)) as ModVersion[]
        setVersions(v ?? [])
      } catch (e) {
        setVersionsError(errMsg(e))
        setVersions([])
      } finally {
        setVersionsLoading(false)
      }
    },
    [serverId],
  )

  const getAllVersions = useCallback(async (projectId: string) => {
    setVersionsLoading(true)
    setVersionsError(null)
    try {
      const v = (await ModGetAllVersions(projectId)) as ModVersion[]
      setVersions(v ?? [])
    } catch (e) {
      setVersionsError(errMsg(e))
      setVersions([])
    } finally {
      setVersionsLoading(false)
    }
  }, [])

  // Records into installError before rethrowing, like every other write here.
  // It is the first call a version switch makes, and a rejection used to reach
  // an empty catch in ModPreviewDialog with nothing written anywhere: the
  // Switch button did nothing at all, twice, and stayed enabled. Modrinth
  // answers 429 often enough, and refuses to resolve a dependency whose project
  // has no published version, that "silently" is the wrong way to fail here.
  const resolveDeps = useCallback(
    async (versionId: string): Promise<ResolvedDependency[]> => {
      setInstallError(null)
      try {
        const deps = (await ModResolveDependencies(serverId, versionId)) as ResolvedDependency[]
        return deps ?? []
      } catch (e) {
        setInstallError(errMsg(e))
        throw e
      }
    },
    [serverId],
  )

  const install = useCallback(
    async (versionIds: string[]) => {
      setInstalling(true)
      setInstallError(null)
      setInstallProgress({})
      try {
        await ModInstall(serverId, versionIds)
      } catch (e) {
        setInstallError(errMsg(e))
        throw e
      } finally {
        setInstalling(false)
        setInstallProgress({})
      }
    },
    [serverId],
  )

  const installLatest = useCallback(
    async (projectId: string) => {
      // Fetch the latest compatible version and install it (with dep resolution).
      setInstalling(true)
      setInstallError(null)
      setInstallProgress({})
      try {
        const v = (await ModGetVersions(serverId, projectId)) as ModVersion[]
        if (!v || v.length === 0) throw new Error('No compatible version found')
        const latest = v[0]
        if (isManualOnly(latest)) throw new ManualDownloadError(latest.pageUrl)
        const deps = (await ModResolveDependencies(serverId, latest.id)) as ResolvedDependency[]
        const nonTrivial = (deps ?? []).filter((d) => !d.alreadyInstalled)
        if (nonTrivial.length > 0 || latest.clientOnly) {
          setInstalling(false)
          throw new ConfirmInstallError(deps ?? [], latest.id, latest.clientOnly)
        }
        await ModInstall(serverId, [latest.id])
      } catch (e: unknown) {
        if (isConfirmInstallError(e) || isManualDownloadError(e)) throw e // dialog or link
        setInstallError(errMsg(e))
        throw e
      } finally {
        setInstalling(false)
        setInstallProgress({})
      }
    },
    [serverId],
  )

  const setEnabled = useCallback(
    async (fileName: string, enabled: boolean) => {
      await ModSetEnabled(serverId, fileName, enabled)
    },
    [serverId],
  )

  const uninstall = useCallback(
    async (fileName: string) => {
      await ModUninstall(serverId, fileName)
    },
    [serverId],
  )

  const installLocal = useCallback(async () => {
    await ModInstallLocal(serverId)
  }, [serverId])

  // Installing *is* the switch: ModInstall removes the file the new one
  // supersedes (same project, or same mod id in the same folder) as part of the
  // install, so there is no second call to make here. This used to list the
  // installed mods afterwards, find the new file by version id and uninstall
  // the old one from the frontend — which left both jars on disk whenever that
  // lookup came back empty, and the duplicate mod id is what a server refuses
  // to start on. Deciding it in Go also covers the browse-side install of a mod
  // that is already on disk, which never went through this function at all.
  const changeVersion = useCallback(
    async (oldFileName: string, newVersionId: string) => {
      setInstalling(true)
      setInstallError(null)
      setInstallProgress({})
      try {
        await ModInstall(serverId, [newVersionId])
      } catch (e) {
        setInstallError(errMsg(e))
        throw e
      } finally {
        setInstalling(false)
        setInstallProgress({})
        setUpdates((prev) => {
          const next = { ...prev }
          delete next[oldFileName]
          return next
        })
      }
    },
    [serverId],
  )

  const moreByAuthor = useCallback(
    async (username: string, excludeProjectId: string): Promise<ModProject[]> => {
      if (!username) return []
      const result = (await ModMoreByAuthor(serverId, username, excludeProjectId)) as ModProject[]
      return result ?? []
    },
    [serverId],
  )

  return {
    installed,
    installedLoading,
    installedError,
    refreshInstalled,
    setEnabled,
    uninstall,
    installLocal,
    changeVersion,
    updates,
    checkUpdates,
    source,
    setSource,
    curseForge,
    searchResults,
    searchTotal,
    searchOffset,
    searchLoading,
    searchError,
    search,
    categories,
    selectedProject,
    projectLoading,
    selectProject,
    clearProject,
    versions,
    versionsLoading,
    versionsError,
    getVersions,
    getAllVersions,
    resolveDeps,
    install,
    installLatest,
    installProgress,
    installing,
    installError,
    moreByAuthor,
  }
}
