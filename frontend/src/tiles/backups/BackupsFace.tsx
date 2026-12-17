import { useMemo } from 'react'
import { Button } from '../../components/ui/Button'
import { FadeText } from '../../components/ui/FadeText'
import { Figure } from '../../components/ui/Figure'
import { FillList } from '../../components/ui/FillList'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import { BackupRunningDialog } from './BackupRunningDialog'
import { ageShort, ago, extractID, gbLabel } from './format'
import { growthSlots } from './growth'
import { useBackupRequest } from './useBackupRequest'
import { useBackups } from './useBackups'
import type { Backup } from './useBackups'

/** One bar per backup, as many as the chart has room for. */
const CHART_SLOTS = 14

/** The Backups tile on the dashboard: the latest backups in the detail the tile's shape has room for. */
export function BackupsFace({ serverId }: { serverId: string }) {
  const shape = useTileShape()
  const { backups, loading, listError, creating, creatingFilename, create } = useBackups(serverId)
  const request = useBackupRequest(serverId, create, creating)
  // World backups are listed on the page. Here the question is whether the whole server is safe.
  const server = useMemo(() => backups.filter((b) => b.kind === 'server'), [backups])

  if (loading) return <p className="text-text-muted m-0">Loading…</p>
  if (listError) return <p className="text-danger m-0">{listError}</p>

  const latest = server[0]
  const onDisk = server.reduce((sum, b) => sum + b.sizeBytes, 0)

  const button = (
    <Button onClick={request.request} disabled={request.busy}>
      {request.label}
    </Button>
  )

  const row = (b: Backup) => (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <FadeText className="flex-1">{b.displayName || extractID(b.filename)}</FadeText>
      <span className="text-text-muted shrink-0">{gbLabel(b.sizeBytes, 0)}</span>
      {b.filename === creatingFilename ? (
        <span className="text-accent w-16 shrink-0 text-right">Backing up</span>
      ) : (
        <span className="text-text-muted w-16 shrink-0 text-right">{ageShort(b.createdAt)}</span>
      )}
    </div>
  )

  const list =
    server.length === 0 ? (
      <p className="text-text-muted m-0 flex-1">No backups yet</p>
    ) : (
      <FillList items={server} rowHeight={32} keyOf={(b) => b.filename}>
        {row}
      </FillList>
    )

  let body
  if (shape === 'strip') {
    body = (
      <div className="@container pt-2">
        <div className="flex items-start gap-8">
          <Figure
            label="Last backup"
            value={latest ? ago(latest.createdAt) : 'Never'}
            valueClass={latest ? undefined : 'text-text-faint'}
          />
          {/* Only where it fits beside the button: the board's Strip is 472 wide. */}
          <div className="hidden @md:block">
            <Figure label="Size" value={latest ? gbLabel(latest.sizeBytes, 0) : '—'} />
          </div>
          <div className="ml-auto">{button}</div>
        </div>
      </div>
    )
  } else if (shape === 'wide') {
    const slots = growthSlots(
      server.map((b) => b.sizeBytes),
      CHART_SLOTS,
    )
    body = (
      <div className="flex min-h-0 flex-1 gap-10">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div
            role="img"
            aria-label={`Backup size over the last ${CHART_SLOTS} backups`}
            className="flex min-h-0 flex-1 items-end gap-1.5"
          >
            {slots.map((slot, i) =>
              slot ? (
                <span
                  key={i}
                  className="bg-active-surface flex-1"
                  // eslint-disable-next-line no-restricted-syntax -- the bar height is its size against the others, a computed percentage
                  style={{ height: `${52 + 40 * slot.norm}%` }}
                />
              ) : (
                <span key={i} className="border-border-hover h-full flex-1 border border-dashed" />
              ),
            )}
          </div>
          <div className="text-text-muted flex justify-between">
            <span>{CHART_SLOTS} backups</span>
            <span>Today</span>
          </div>
        </div>
        <div className="flex w-95 shrink-0 flex-col gap-2">
          {list}
          <div className="flex">{button}</div>
        </div>
      </div>
    )
  } else {
    body = (
      <>
        {list}
        <div className="flex">{button}</div>
      </>
    )
  }

  return (
    <>
      {server.length > 0 && <TileMeta>{gbLabel(onDisk, 0)}</TileMeta>}
      {body}
      <BackupRunningDialog
        open={request.asking}
        onBackUpNow={request.backUpNow}
        onStopAndBackUp={request.stopAndBackUp}
        onCancel={request.cancel}
      />
    </>
  )
}
