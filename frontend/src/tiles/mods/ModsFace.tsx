import { useMemo } from 'react'
import { FadeText } from '../../components/ui/FadeText'
import { Figure } from '../../components/ui/Figure'
import { FillList } from '../../components/ui/FillList'
import { Tag } from '../../components/ui/Tag'
import { fitItems, useGridFit } from '../../hooks/useGridFit'
import { loaderLabel } from '../../lib/loaders'
import { useProcessesStore } from '../../stores/useProcessesStore'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import { faceOrder } from './modList'
import { ModIcon } from './ModIcon'
import type { InstalledMod, ModUpdateInfo } from './useMods'

interface Props {
  serverId: string
  installed: InstalledMod[]
  updates: Record<string, ModUpdateInfo>
  loading: boolean
  error: string | null
  kind: 'mods' | 'plugins'
  detecting: boolean
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** The Mods or Plugins tile on the dashboard, in the detail the tile's shape has room for. */
export function ModsFace({ serverId, installed, updates, loading, error, kind, detecting }: Props) {
  const shape = useTileShape()
  const config = useServerConfigStore((s) => s.configs.find((c) => c.id === serverId))
  const process = useProcessesStore((s) => s.processes['mod:' + serverId])
  const ordered = useMemo(() => faceOrder(installed, updates), [installed, updates])
  const hasUpdate = (m: InstalledMod) => !!updates[m.fileName]?.updateAvailable
  const updateCount = installed.filter(hasUpdate).length
  const clientOnly = installed.filter((m) => m.clientOnly).length

  let meta: string
  if (process?.status === 'running') meta = `Installing ${Math.round(process.percent)}%`
  else if (detecting) meta = 'Detecting server type'
  else if (shape === 'strip') {
    meta = config?.loader
      ? `${loaderLabel(config.loader)} ${config.loaderVersion ?? ''}`.trim()
      : ''
  } else {
    meta = String(installed.length)
    if (updateCount > 0) meta += `, ${plural(updateCount, 'update', 'updates')}`
  }

  let body
  if (error) body = <p className="text-danger m-0">{error}</p>
  else if (loading && installed.length === 0) body = <p className="text-text-muted m-0">Loading…</p>
  else if (installed.length === 0) body = <p className="text-text-muted m-0">No {kind} installed</p>
  else if (shape === 'strip') {
    body = (
      <div className="grid grid-cols-3 gap-3 pt-2">
        <Figure label={kind === 'plugins' ? 'Plugins' : 'Mods'} value={String(installed.length)} />
        <Figure label="Updates" value={String(updateCount)} />
        <Figure label="Client only" value={String(clientOnly)} />
      </div>
    )
  } else if (shape === 'wide') {
    body = <WideGrid mods={ordered} hasUpdate={hasUpdate} />
  } else {
    body = (
      <FillList items={ordered} rowHeight={28} keyOf={(m) => m.fileName} moreClass="pl-[26px]">
        {(m) => (
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <ModIcon url={m.iconUrl} size={18} />
            <FadeText className={`flex-1 ${m.enabled ? '' : 'text-text-muted'}`}>
              {m.displayName}
            </FadeText>
            {hasUpdate(m) ? (
              <Tag>Update</Tag>
            ) : (
              shape !== 'column' && (
                <span className="text-text-muted max-w-24 shrink-0">
                  <FadeText>{m.versionNumber}</FadeText>
                </span>
              )
            )}
          </span>
        )}
      </FillList>
    )
  }

  return (
    <>
      <TileMeta>{meta}</TileMeta>
      {body}
    </>
  )
}

/** Four columns of two-line cells; rows spread over the height, the last cell the count of the rest. */
function WideGrid({
  mods,
  hasUpdate,
}: {
  mods: InstalledMod[]
  hasUpdate: (m: InstalledMod) => boolean
}) {
  const [measure, capacity] = useGridFit(mods.length)
  const { shown, more } = fitItems(mods, capacity)
  return (
    <ul
      ref={measure}
      aria-label="Installed"
      className="m-0 grid min-h-0 flex-1 list-none auto-rows-[48px] grid-cols-4 content-between gap-x-6 overflow-hidden p-0"
    >
      {shown.map((m) => (
        <li key={m.fileName} className="flex h-12 min-w-0 items-center gap-2.5">
          <ModIcon url={m.iconUrl} size={32} />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <FadeText className={m.enabled ? '' : 'text-text-muted'}>{m.displayName}</FadeText>
            <span className="text-text-muted">
              <FadeText>{m.versionNumber}</FadeText>
            </span>
          </span>
          {hasUpdate(m) && <Tag>Update</Tag>}
        </li>
      ))}
      {more > 0 && (
        <li className="text-text-muted flex h-12 items-center pl-[42px]">{more} more</li>
      )}
    </ul>
  )
}
