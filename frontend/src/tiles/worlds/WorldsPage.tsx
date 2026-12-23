import { lazy, Suspense, useState } from 'react'
import { FadeText } from '../../components/ui/FadeText'
import { useIsPhone } from '../../hooks/useIsPhone'
import { Inspector } from '../../components/ui/Inspector'
import { Page, Panel, PanelBar } from '../../components/ui/Panel'
import { fmtBytes, relativeMs } from '../../lib/format'
import type { useWorlds, WorldSystem } from './useWorlds'
import type { useWorldBackups } from './useWorldBackups'
import { WorldDetail } from './WorldDetail'

// Lazy-load the heavy 3D scene so three.js only ships when the tile is maximized.
const WorldsScene = lazy(() =>
  import('./scene/WorldsScene').then((m) => ({ default: m.WorldsScene })),
)

const COLUMNS =
  'grid-cols-[minmax(0,1fr)_80px_100px_120px] phone:grid-cols-[minmax(0,1fr)_auto_auto]'

interface Props {
  worlds: ReturnType<typeof useWorlds>
  backups: ReturnType<typeof useWorldBackups>
}

/** The worlds, the galaxy they orbit in, and the inspector of the selected world: the maximized Worlds page. */
export function WorldsPage({ worlds: state, backups }: Props) {
  const { worlds, loading, error } = state
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  // A phone has no room for the galaxy, and is spared loading three.js for it.
  const isPhone = useIsPhone()
  const selected: WorldSystem | null =
    worlds.find((w) => w.name === selectedName) ?? worlds.find((w) => w.active) ?? worlds[0] ?? null

  const total = worlds.reduce((sum, w) => sum + w.totalSize, 0)

  return (
    <Page>
      <Panel className="flex-1 pb-2">
        <PanelBar title="Worlds">
          {worlds.length > 0 && <span className="text-text-muted">{fmtBytes(total)}</span>}
        </PanelBar>

        <div className={`text-text-muted grid shrink-0 items-center gap-3 px-3 py-1 ${COLUMNS}`}>
          <span>Name</span>
          <span />
          <span className="text-right">Size</span>
          <span className="phone:hidden">Played</span>
        </div>

        <div className="phone:max-h-none phone:flex-1 flex max-h-[45%] shrink-0 flex-col overflow-y-auto">
          {worlds.map((w) => (
            <button
              key={w.name}
              type="button"
              onClick={() => {
                setSelectedName(w.name)
                setDetailOpen(true)
              }}
              aria-pressed={w === selected}
              className={`hover:bg-hover grid shrink-0 cursor-pointer items-center gap-3 p-3 text-left ${COLUMNS} ${
                w === selected ? 'bg-hover' : ''
              }`}
            >
              <span className="font-medium">
                <FadeText>{w.name}</FadeText>
              </span>
              <span className="text-accent">{w.active ? 'Active' : ''}</span>
              <span className="text-text-secondary text-right">{fmtBytes(w.totalSize)}</span>
              <span className="text-text-secondary phone:hidden">
                {w.meta.found && w.meta.lastPlayed > 0
                  ? relativeMs(w.meta.lastPlayed)
                  : relativeMs(w.modified)}
              </span>
            </button>
          ))}
          {worlds.length === 0 && (
            <p className={`m-0 px-3 py-3 ${error ? 'text-danger' : 'text-text-muted'}`}>
              {error ?? (loading ? 'Loading worlds' : 'No worlds yet')}
            </p>
          )}
        </div>

        {worlds.length > 0 && !isPhone && (
          <div className="relative mt-2 min-h-0 flex-1">
            <Suspense fallback={null}>
              <WorldsScene
                worlds={worlds}
                selected={selected?.name ?? null}
                onSelect={setSelectedName}
              />
            </Suspense>
          </div>
        )}
      </Panel>

      <Inspector
        detail={{
          open: detailOpen && selected?.name === selectedName,
          label: selected?.name ?? 'World',
          onBack: () => setDetailOpen(false),
        }}
      >
        {selected ? (
          <WorldDetail
            world={selected}
            onSetActive={state.setActive}
            onDelete={state.deleteWorld}
            onRename={async (old, next) => {
              await state.rename(old, next)
              setSelectedName(next)
            }}
            onDuplicate={state.duplicate}
            onOpenFolder={state.openFolder}
            onBackup={state.backup}
            backups={backups.backups}
            onRestoreBackup={backups.restore}
            onDeleteBackup={backups.remove}
            onRefresh={state.refresh}
          />
        ) : (
          <p className="text-text-muted m-0">No world selected</p>
        )}
      </Inspector>
    </Page>
  )
}
