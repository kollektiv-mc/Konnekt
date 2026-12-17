import { fmtBytes, fmtDate, relativeMs } from '../../lib/format'
import { FadeText } from '../../components/ui/FadeText'
import { FillList } from '../../components/ui/FillList'
import { Figure } from '../../components/ui/Figure'
import { Tag } from '../../components/ui/Tag'
import { useBackups } from '../backups/useBackups'
import type { Backup } from '../backups/useBackups'
import { Section, SectionEmpty } from './Section'

const ROW_HEIGHT = 28
// The latest gets the figure; these are the ones behind it, enough to see
// whether backups are still running on schedule, which one number does not
// tell you.
const OLDER_SHOWN = 3

/**
 * What a backup covers.
 *
 * `models.Backup.Kind` is "server" or "world", and a world backup carries the
 * world it came from. Both already exist (the Worlds tile's per-world Backup
 * action writes `kind: "world"`, backend/services/backup.go), so this is a
 * real distinction from the first render, not a placeholder for one.
 */
function KindTag({ backup }: { backup: Backup }) {
  return <Tag>{backup.kind === 'world' ? (backup.world ?? 'World') : 'Server'}</Tag>
}

export function BackupsSection({ serverId }: { serverId: string }) {
  const { backups, loading, listError } = useBackups(serverId)

  // Every kind, not just full-server ones. Filtering to `kind === 'server'` hid
  // per-world backups under a heading that says "Backups", which is the wrong
  // answer to "when was this server last backed up".
  //
  // Go's ListBackups already sorts newest-first
  // (backend/services/backup.go), so this is a slice rather than a sort.
  const [latest, ...older] = backups

  return (
    <Section tileId="backups" label="Backups" meta={backups.length || undefined}>
      {!latest ? (
        <SectionEmpty>
          {loading ? 'Loading' : listError ? 'Backups unavailable' : 'No backups yet'}
        </SectionEmpty>
      ) : (
        <>
          <div className="flex items-start justify-between gap-3">
            <Figure
              value={fmtBytes(latest.sizeBytes)}
              label={`${relativeMs(latest.createdAt)} · ${fmtDate(latest.createdAt)}`}
            />
            <KindTag backup={latest} />
          </div>
          <FillList
            items={older.slice(0, OLDER_SHOWN)}
            rowHeight={ROW_HEIGHT}
            keyOf={(b) => b.filename}
          >
            {(b) => (
              <div className="text-text-muted flex w-full min-w-0 items-center gap-3">
                <FadeText className="flex-1">{relativeMs(b.createdAt)}</FadeText>
                <span className="shrink-0">{fmtBytes(b.sizeBytes)}</span>
                <KindTag backup={b} />
              </div>
            )}
          </FillList>
        </>
      )}
    </Section>
  )
}
