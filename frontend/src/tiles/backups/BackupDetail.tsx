import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { FormField } from '../../components/ui/FormField'
import {
  Field,
  Fields,
  GroupHeading,
  InspectorActions,
  InspectorTitle,
} from '../../components/ui/Inspector'
import { TextInput } from '../../components/ui/TextInput'
import { fmtBytes } from '../../lib/format'
import { extractID, parseTags, whenLabel } from './format'
import type { Backup } from './useBackups'
import { useBackupWorlds } from './useBackupWorlds'
import type { WorldSystem } from './useBackupWorlds'

const DIMENSION_LABEL: Record<string, string> = {
  overworld: 'Overworld',
  nether: 'Nether',
  the_end: 'The End',
}

const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

function WorldBlock({ world }: { world: WorldSystem }) {
  const meta = world.meta?.found ? world.meta : null
  const name = meta?.levelName || world.name
  const dimensions = world.dimensions ?? []

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-medium">{name}</span>
        <span className="text-text-muted shrink-0">
          {world.active && <span className="text-accent mr-2">Active</span>}
          {fmtBytes(world.totalSize)}
        </span>
      </div>
      <Fields>
        {meta?.version && <Field label="Version">{meta.version}</Field>}
        {meta?.gameMode && (
          <Field label="Mode">
            {capitalize(meta.gameMode)}
            {meta.hardcore && ', hardcore'}
          </Field>
        )}
        {meta?.difficulty && <Field label="Difficulty">{capitalize(meta.difficulty)}</Field>}
        {meta?.seed && (
          <Field label="Seed" copy={meta.seed}>
            {meta.seed}
          </Field>
        )}
        {meta && <Field label="Spawn">{`${meta.spawnX}, ${meta.spawnY}, ${meta.spawnZ}`}</Field>}
        {meta && meta.lastPlayed > 0 && (
          <Field label="Last played">{whenLabel(meta.lastPlayed)}</Field>
        )}
        {dimensions
          .filter((d) => d.size > 0)
          .map((d) => (
            <Field key={d.kind} label={DIMENSION_LABEL[d.kind] ?? d.kind}>
              {fmtBytes(d.size)}
            </Field>
          ))}
      </Fields>
    </div>
  )
}

interface MetaFormProps {
  backup: Backup
  onUpdateMeta: (filename: string, displayName: string, tags: string[]) => void
}

/** Name and tags: each saves when it loses focus or on Enter, and Escape puts the old value back. */
function MetaForm({ backup, onUpdateMeta }: MetaFormProps) {
  const [name, setName] = useState(backup.displayName)
  const [tags, setTags] = useState(backup.tags.join(', '))

  const commitName = () => {
    const trimmed = name.trim()
    setName(trimmed)
    if (trimmed !== backup.displayName) onUpdateMeta(backup.filename, trimmed, backup.tags)
  }

  const commitTags = () => {
    const next = parseTags(tags)
    setTags(next.join(', '))
    if (next.join() !== backup.tags.join()) onUpdateMeta(backup.filename, backup.displayName, next)
  }

  const keys = (commit: () => void, reset: () => void) => (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    } else if (e.key === 'Escape') {
      reset()
    }
  }

  return (
    <>
      <FormField label="Name">
        <TextInput
          label="Name"
          value={name}
          placeholder={extractID(backup.filename)}
          onChange={(e) => setName(e.target.value)}
          onBlur={commitName}
          onKeyDown={keys(commitName, () => setName(backup.displayName))}
        />
      </FormField>
      <FormField label="Tags">
        <TextInput
          label="Tags"
          value={tags}
          placeholder="auto, keep"
          onChange={(e) => setTags(e.target.value)}
          onBlur={commitTags}
          onKeyDown={keys(commitTags, () => setTags(backup.tags.join(', ')))}
        />
      </FormField>
    </>
  )
}

interface Props {
  serverId: string
  backup: Backup
  serverRunning: boolean
  inProgress: boolean
  onRestore: (b: Backup) => void
  onDelete: (b: Backup) => void
  onUpdateMeta: (filename: string, displayName: string, tags: string[]) => void
}

/** What the Backups inspector shows for the selected backup, its editable name and tags, and its actions. */
export function BackupDetail({
  serverId,
  backup,
  serverRunning,
  inProgress,
  onRestore,
  onDelete,
  onUpdateMeta,
}: Props) {
  const worlds = useBackupWorlds(serverId, backup.filename)

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
        <InspectorTitle>{backup.displayName || extractID(backup.filename)}</InspectorTitle>
        <Fields>
          <Field label="Created">{whenLabel(backup.createdAt)}</Field>
          <Field label="Size">{inProgress ? 'Backing up…' : fmtBytes(backup.sizeBytes)}</Field>
          {backup.world && <Field label="World">{backup.world}</Field>}
          <Field label="File" copy={backup.filename}>
            {backup.filename}
          </Field>
          {backup.lodsSkipped && <Field label="LODs">Not included, server was running</Field>}
        </Fields>

        {!inProgress && (
          <>
            <MetaForm key={backup.filename} backup={backup} onUpdateMeta={onUpdateMeta} />
            <GroupHeading aside={worlds.length > 0 ? worlds.length : undefined}>
              Worlds
            </GroupHeading>
            {worlds.length === 0 ? (
              <p className="text-text-muted m-0">No world data</p>
            ) : (
              worlds.map((w) => <WorldBlock key={w.name} world={w} />)
            )}
          </>
        )}
      </div>
      {!inProgress && (
        <InspectorActions>
          <Button size="lg" disabled={serverRunning} onClick={() => onRestore(backup)}>
            Restore
          </Button>
          <Button variant="danger-quiet" size="lg" onClick={() => onDelete(backup)}>
            Delete
          </Button>
        </InspectorActions>
      )}
    </>
  )
}
