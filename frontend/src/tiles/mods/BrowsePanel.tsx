// aislop-ignore-file code-quality/duplicate-block -- #313
import { useState, useEffect, useCallback } from 'react'
import type {
  CurseForgeStatus,
  ModProject,
  ModSource,
  ModVersion,
  ResolvedDependency,
} from './useMods'
import { ContentCard } from './ContentCard'
import { ContentDetailPanel } from './ContentDetailPanel'
import { Pagination } from './Pagination'
import { Button } from '../../components/ui/Button'
import { Inspector } from '../../components/ui/Inspector'
import { Panel, PanelBar } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { TextInput } from '../../components/ui/TextInput'
import { OptionMenu } from './OptionMenu'

interface Props {
  results: ModProject[]
  total: number
  offset: number
  loading: boolean
  error: string | null
  categories: string[]
  source: ModSource
  onSourceChange: (source: ModSource) => void
  curseForge: CurseForgeStatus | null
  selectedProject: ModProject | null
  projectLoading: boolean
  versions: ModVersion[]
  versionsLoading: boolean
  versionsError?: string | null
  installing: boolean
  installError: string | null
  onSearch: (query: string, categories: string[], offset?: number, sort?: string) => void
  onSelectProject: (project: ModProject) => void
  onClearProject: () => void
  onGetVersions: (projectId: string) => void
  onGetAllVersions: (projectId: string) => void
  onResolveDeps: (versionId: string) => Promise<ResolvedDependency[]>
  onInstall: (versionIds: string[]) => Promise<void>
  onInstallLatest: (projectId: string) => Promise<void>
  moreByAuthor: (username: string, excludeProjectId: string) => Promise<ModProject[]>
  installedProjectIds?: Set<string>
  /** "mods" or "plugins", for the page's own name and the way back. */
  kind: 'mods' | 'plugins'
  onBack: () => void
}

const SOURCES: { value: ModSource; label: string }[] = [
  { value: 'modrinth', label: 'Modrinth' },
  { value: 'curseforge', label: 'CurseForge' },
]

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Relevance' },
  { value: 'downloads', label: 'Downloads' },
  { value: 'follows', label: 'Popularity' },
  { value: 'newest', label: 'Date published' },
  { value: 'updated', label: 'Updated' },
]

// ContentCard's own columns; a phone keeps the icon and the name.
const COLUMNS = 'grid-cols-[32px_minmax(0,1fr)_90px_90px] phone:grid-cols-[32px_minmax(0,1fr)]'

export function BrowsePanel({
  results,
  total,
  offset,
  loading,
  error,
  categories,
  source,
  onSourceChange,
  curseForge,
  selectedProject,
  projectLoading,
  versions,
  versionsLoading,
  versionsError,
  installing,
  installError,
  onSearch,
  onSelectProject,
  onClearProject,
  onGetVersions,
  onGetAllVersions,
  onResolveDeps,
  onInstall,
  onInstallLatest,
  moreByAuthor,
  installedProjectIds,
  kind,
  onBack,
}: Props) {
  const [query, setQuery] = useState('')
  const [selectedCats, setSelectedCats] = useState<string[]>([])
  const [sortBy, setSortBy] = useState('')
  const [moreProjects, setMoreProjects] = useState<ModProject[]>([])

  // CurseForge answers nothing without an API key, so with none the panel
  // says where to add one instead of searching.
  const needsKey = source === 'curseforge' && !(curseForge?.keySet || curseForge?.builtIn)
  const sourceLabel = SOURCES.find((o) => o.value === source)?.label ?? 'Modrinth'

  // Categories are each source's own, so a switch drops the selection.
  const changeSource = (next: ModSource) => {
    setSelectedCats([])
    onSourceChange(next)
  }

  // ── Debounced search: query / categories / sort / source changes ────────────
  useEffect(() => {
    if (needsKey) return
    const t = setTimeout(() => onSearch(query, selectedCats, 0, sortBy), 300)
    return () => clearTimeout(t)
  }, [query, selectedCats, sortBy, source, needsKey]) // intentionally omit onSearch

  // ── More by author ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!selectedProject?.author) {
      setMoreProjects([])
      return
    }
    let cancelled = false
    moreByAuthor(selectedProject.author, selectedProject.id)
      .then((ps) => {
        if (!cancelled) setMoreProjects(ps)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [selectedProject?.id, selectedProject?.author]) // intentionally omit moreByAuthor

  const toggleCat = useCallback((cat: string) => {
    setSelectedCats((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]))
  }, [])

  const goToPage = (next: number) => {
    onSearch(query, selectedCats, next, sortBy)
    document.getElementById('mod-results')?.scrollTo({ top: 0 })
  }

  return (
    <>
      <Panel className="flex-1 pb-2">
        <PanelBar title={`Find ${kind}`}>
          <Segmented options={SOURCES} value={source} onChange={changeSource} label="Source" />
          <TextInput
            label={`Search ${sourceLabel}`}
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="phone:order-first phone:w-full phone:max-w-none phone:flex-none max-w-80 min-w-24 flex-1 py-1.5!"
          />
          <OptionMenu
            label={`Sort: ${SORT_OPTIONS.find((o) => o.value === sortBy)?.label}`}
            groups={[{ options: SORT_OPTIONS.map((o) => ({ ...o, active: o.value === sortBy })) }]}
            onPick={(_, v) => setSortBy(v)}
          />
          <OptionMenu
            label={selectedCats.length > 0 ? `Categories · ${selectedCats.length}` : 'Categories'}
            disabled={categories.length === 0}
            closeOnPick={false}
            maxHeight={300}
            groups={[
              {
                options: [
                  { value: '', label: 'All', active: selectedCats.length === 0 },
                  ...categories.map((c) => ({
                    value: c,
                    label: c,
                    active: selectedCats.includes(c),
                  })),
                ],
              },
            ]}
            onPick={(_, v) => (v === '' ? setSelectedCats([]) : toggleCat(v))}
          />
          <Button className="ml-auto" onClick={onBack}>
            Back to {kind}
          </Button>
        </PanelBar>

        {error && (
          <p role="alert" className="text-danger m-0 shrink-0 px-3 pb-2">
            {error}
          </p>
        )}

        <div className="text-text-muted flex shrink-0 items-center gap-3 px-3 py-1">
          <div className={`grid min-w-0 flex-1 items-center gap-3 ${COLUMNS}`}>
            <span />
            <span>Name</span>
            <span className="phone:hidden text-right">Downloads</span>
            <span className="phone:hidden text-right">Updated</span>
          </div>
          <span className="phone:hidden w-24" />
        </div>

        <div
          id="mod-results"
          className={`duration-fast flex min-h-0 flex-1 flex-col overflow-y-auto transition-opacity ${
            loading && results.length > 0 ? 'opacity-50' : 'opacity-100'
          }`}
        >
          {needsKey && (
            <p className="text-text-muted m-0 flex flex-1 items-center justify-center">
              CurseForge needs an API key. Add one in Settings, under Mod sources.
            </p>
          )}
          {!needsKey && loading && results.length === 0 && (
            <p className="text-text-muted m-0 px-3 py-2">Searching…</p>
          )}
          {!needsKey && !loading && !error && results.length === 0 && (
            <p className="text-text-muted m-0 flex flex-1 items-center justify-center">
              {query || selectedCats.length > 0
                ? 'No results. Try different keywords or categories.'
                : `Search ${sourceLabel} for mods and plugins.`}
            </p>
          )}
          {results.map((project) => (
            <ContentCard
              key={project.id}
              project={project}
              selected={selectedProject?.id === project.id}
              installing={installing}
              alreadyInstalled={installedProjectIds?.has(project.id)}
              onClick={() => onSelectProject(project)}
              onInstallLatest={onInstallLatest}
              onInstall={onInstall}
            />
          ))}
        </div>

        <Pagination total={total} offset={offset} onPage={goToPage} />
      </Panel>

      {selectedProject ? (
        <ContentDetailPanel
          project={selectedProject}
          projectLoading={projectLoading}
          versions={versions}
          versionsLoading={versionsLoading}
          versionsError={versionsError}
          installing={installing}
          installError={installError}
          moreByAuthorProjects={moreProjects}
          onGetVersions={onGetVersions}
          onGetAllVersions={onGetAllVersions}
          onResolveDeps={onResolveDeps}
          onInstall={onInstall}
          onInstallLatest={onInstallLatest}
          onClose={onClearProject}
          onSelectProject={onSelectProject}
          installedProjectIds={installedProjectIds}
        />
      ) : (
        <Inspector className="phone:hidden">
          <p className="text-text-muted m-0">No {kind === 'plugins' ? 'plugin' : 'mod'} selected</p>
        </Inspector>
      )}
    </>
  )
}
