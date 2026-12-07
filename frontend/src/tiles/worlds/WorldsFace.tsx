import type { WorldSystem } from './useWorlds'
import { FadeText } from '../../components/ui/FadeText'
import { FillList } from '../../components/ui/FillList'
import { Figure } from '../../components/ui/Figure'
import { fmtBytes, relativeMs } from '../../lib/format'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import { DimensionBars } from './DimensionBars'
import { capitalise } from './when'

interface Props {
  worlds: WorldSystem[]
  loading: boolean
  error: string | null
}

const playedOf = (w: WorldSystem) =>
  relativeMs(w.meta.found && w.meta.lastPlayed ? w.meta.lastPlayed : w.modified)

/**
 * The Worlds tile on the dashboard, in the detail its shape has room for: the
 * active world as three figures, the worlds as a list, or both side by side.
 *
 * Presentational on purpose. The page holds the WebGL scene behind `lazy()`, and
 * keeping this half free of it keeps three.js out of the entry chunk.
 */
export function WorldsFace({ worlds, loading, error }: Props) {
  const shape = useTileShape()
  const active = worlds.find((w) => w.active) ?? worlds[0]

  if (worlds.length === 0) {
    return (
      <p className={`m-0 ${error ? 'text-danger' : 'text-text-muted'}`}>
        {error ?? (loading ? 'Loading worlds' : 'No worlds yet')}
      </p>
    )
  }

  const meta = (
    <TileMeta>
      {worlds.length} {worlds.length === 1 ? 'world' : 'worlds'}
    </TileMeta>
  )

  if (shape === 'strip') {
    return (
      <>
        {meta}
        {/* The third figure needs the 472px of a four-column tile; narrower, two fit. */}
        <div className="@container pt-2">
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3 @[420px]:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-2xl leading-none font-semibold tracking-[-0.02em] whitespace-nowrap">
                <FadeText>{active.name}</FadeText>
              </span>
              {active.active && <span className="text-accent">Active</span>}
            </div>
            <Figure label="Size" value={fmtBytes(active.totalSize)} />
            <div className="hidden @[420px]:block">
              <Figure
                label="Difficulty"
                value={
                  active.meta.found && active.meta.difficulty
                    ? capitalise(active.meta.difficulty)
                    : '—'
                }
              />
            </div>
          </div>
        </div>
      </>
    )
  }

  if (shape === 'wide') {
    return (
      <>
        {meta}
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-10 pt-2">
          {/* A column that wraps: a block that does not fit whole moves to a second column, clipped away. */}
          <div className="flex h-full min-h-0 min-w-0 flex-col flex-wrap content-start gap-y-5 overflow-hidden [&>*]:w-full">
            <div className="flex items-baseline gap-3">
              <span className="min-w-0 text-xl font-semibold tracking-[-0.02em]">
                <FadeText>{active.name}</FadeText>
              </span>
              {active.active && <span className="text-accent">Active</span>}
            </div>
            <DimensionBars world={active} variant="face" />
            {active.meta.found && (
              <div className="grid grid-cols-3 gap-3">
                <Detail label="Seed" value={active.meta.seed} />
                <Detail
                  label="Spawn"
                  value={`${active.meta.spawnX}, ${active.meta.spawnY}, ${active.meta.spawnZ}`}
                />
                <Detail label="Difficulty" value={capitalise(active.meta.difficulty)} />
              </div>
            )}
          </div>
          <div className="flex min-h-0 min-w-0 flex-col">
            <div className="text-text-muted -mx-2 flex h-7 shrink-0 items-center gap-3 px-2">
              <span className="flex-1">World</span>
              <span className="w-20 text-right">Played</span>
              <span className="w-16 text-right">Size</span>
            </div>
            <FillList items={worlds} rowHeight={36} keyOf={(w) => w.name}>
              {(w) => (
                <div
                  className={`hover:bg-hover -mx-2 flex h-full min-w-0 flex-1 items-center gap-3 px-2 ${
                    w === active ? 'bg-hover' : ''
                  }`}
                >
                  <FadeText className="flex-1">{w.name}</FadeText>
                  <span className="text-text-muted w-20 text-right">{playedOf(w)}</span>
                  <span className="text-text-muted w-16 text-right">{fmtBytes(w.totalSize)}</span>
                </div>
              )}
            </FillList>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      {meta}
      <FillList items={worlds} rowHeight={36} keyOf={(w) => w.name}>
        {(w) => (
          <div
            className={`hover:bg-hover -mx-2 flex h-full min-w-0 flex-1 items-center gap-3 px-2 ${
              w === active ? 'bg-hover' : ''
            }`}
          >
            <FadeText className="flex-1">{w.name}</FadeText>
            {w.active && <span className="text-accent shrink-0">Active</span>}
            <span className="text-text-muted w-16 shrink-0 text-right">
              {fmtBytes(w.totalSize)}
            </span>
          </div>
        )}
      </FillList>
    </>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-text-muted">{label}</span>
      <FadeText>{value}</FadeText>
    </div>
  )
}
