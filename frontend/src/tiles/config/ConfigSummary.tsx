import { useCallback, useEffect, useRef, useState } from 'react'
import { ReadConfigFile, WriteConfigFile } from '../../../wailsjs/go/main/App'
import { PROPERTIES_SCHEMA } from './form/propertiesSchema'
import { applyPropertyEdit } from './form/parseProperties'
import type { FieldType } from './form/inferType'
import { optionLabel } from './form/optionLabel'
import { decodeEscapes } from './motd'
import { MotdPreviewLine } from './MotdLine'
import { fitItems, useGridFit } from '../../hooks/useGridFit'
import { Button } from '../../components/ui/Button'
import { FadeText } from '../../components/ui/FadeText'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import { TextInput } from '../../components/ui/TextInput'
import { RotateCw } from '../../lib/icons'
import type { TileShape } from '../../lib/tileShape'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import { errMsg } from '../../lib/ipc'

// The settings a glance is for, most useful first: who can join and how, then
// the world, then the settings an owner reaches for less. The first four are
// what a strip shows.
const ORDERED_KEYS: string[] = [
  'max-players',
  'gamemode',
  'difficulty',
  'server-port',
  'view-distance',
  'simulation-distance',
  'pvp',
  'white-list',
  'online-mode',
  'allow-flight',
  'spawn-protection',
  'hardcore',
  'level-name',
  'level-seed',
  'enable-rcon',
  'max-world-size',
  'max-tick-time',
  'generate-structures',
  'spawn-monsters',
  'enable-command-block',
  'force-gamemode',
  'player-idle-timeout',
  'enforce-secure-profile',
  'enforce-whitelist',
  'allow-nether',
  'spawn-animals',
  'spawn-npcs',
  'level-type',
  'network-compression-threshold',
  'rate-limit',
  'pause-when-empty-seconds',
  'prevent-proxy-connections',
  'hide-online-players',
  'log-ips',
  'rcon.port',
  'rcon.password',
  'broadcast-rcon-to-ops',
  'enable-query',
  'query.port',
  'resource-pack',
  'require-resource-pack',
  'resource-pack-prompt',
]

/** Settings per row, by the width the shape has. */
const COLUMNS: Record<TileShape, string> = {
  column: 'grid-cols-1',
  card: 'grid-cols-2',
  tall: 'grid-cols-2',
  strip: 'grid-cols-4',
  wide: 'grid-cols-4',
}
const STRIP_CELLS = 4

interface Props {
  serverId: string
}

function parseRawProps(raw: string): Record<string, string> {
  const map: Record<string, string> = {}
  for (const line of raw.split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#') || t.startsWith('!')) continue
    const eq = t.indexOf('=')
    if (eq === -1) continue
    map[t.slice(0, eq).trim()] = t.slice(eq + 1).trim()
  }
  return map
}

// Shown masked: a glance at the dashboard should not put a password on screen.
const SECRET_KEYS = new Set(['rcon.password'])

function displayValue(key: string, rawVal: string, type: FieldType): string {
  if (type === 'boolean') return rawVal === 'true' ? 'On' : 'Off'
  if (SECRET_KEYS.has(key) && rawVal) return '••••••'
  // The file's escapes (`minecraft\:normal`, `\u00e9`) are how Java stores the
  // value, not what it is.
  const value = decodeEscapes(rawVal).replace(/\\(.)/g, '$1')
  return type === 'enum' ? optionLabel(value) : value
}

interface CellProps {
  propKey: string
  label: string
  type: FieldType
  rawVal: string
  options?: string[]
  editing: boolean
  editValue: string
  saving: boolean
  onStartEdit: () => void
  onEditChange: (v: string) => void
  onEditCommit: () => void
  onEditCancel: () => void
  onToggle: () => void
  onCycle: () => void
}

/**
 * One setting as label over value. Every cell is one height, which
 * `useGridFit` counts on.
 */
function PropCell({
  propKey,
  label,
  type,
  rawVal,
  options,
  editing,
  editValue,
  saving,
  onStartEdit,
  onEditChange,
  onEditCommit,
  onEditCancel,
  onToggle,
  onCycle,
}: CellProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  // prevent blur from committing when pressing Escape
  const cancelledRef = useRef(false)

  useEffect(() => {
    if (editing) {
      cancelledRef.current = false
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editing])

  const onClick =
    type === 'boolean' ? onToggle : type === 'enum' && options?.length ? onCycle : undefined
  const disp = displayValue(propKey, rawVal, type)
  const value = disp ? <FadeText>{disp}</FadeText> : <span className="text-text-muted">None</span>
  const valueClass = `min-w-0 text-left transition-opacity ${saving ? 'opacity-40' : ''}`

  return (
    <li className="relative flex h-10 min-w-0 flex-col justify-center">
      <span className="text-text-muted min-w-0 text-xs">
        <FadeText>{label}</FadeText>
      </span>

      {editing ? (
        <TextInput
          ref={inputRef}
          label={label}
          value={editValue}
          onChange={(e) => onEditChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onEditCommit()
            if (e.key === 'Escape') {
              cancelledRef.current = true
              onEditCancel()
            }
          }}
          onBlur={() => {
            if (!cancelledRef.current) onEditCommit()
          }}
          className="w-full px-1.5! py-0! text-xs"
        />
      ) : onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={`${valueClass} row-button cursor-pointer bg-transparent p-0`}
        >
          {value}
        </button>
      ) : (
        <span className={valueClass} onDoubleClick={onStartEdit}>
          {value}
        </span>
      )}
    </li>
  )
}

/**
 * The Config tile's face: server.properties at a glance, never scrolled.
 *
 * The MOTD leads, rendered the way a client shows it, and the settings follow
 * as label-over-value cells in `ORDERED_KEYS`' order. What does not fit gives
 * its last cell to a count of the rest; the maximized editor holds all of
 * them. A switch or a choice still flips with a click and a value still edits
 * on a double-click; each writes the file at once, so a face holds no
 * unsaved change.
 */
export function ConfigSummary({ serverId }: Props) {
  const shape = useTileShape()
  const [rawContent, setRawContent] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')

  const load = useCallback(async () => {
    try {
      const raw = await ReadConfigFile(serverId, 'server.properties')
      setRawContent(raw)
      setError(null)
    } catch (e) {
      setError(errMsg(e))
    }
  }, [serverId])

  useEffect(() => {
    load()
  }, [load])

  const props = rawContent ? parseRawProps(rawContent) : {}
  // Only show keys that exist in the file (don't pollute with all possible keys)
  const keys = ORDERED_KEYS.filter((k) => k in props)
  const strip = shape === 'strip'
  const [measure, capacity] = useGridFit(keys.length)
  const { shown, more } = strip
    ? { shown: keys.slice(0, STRIP_CELLS), more: 0 }
    : fitItems(keys, capacity)

  async function commit(key: string, rawStringValue: string) {
    if (!rawContent) return
    const newContent = applyPropertyEdit(rawContent, key, rawStringValue)
    setRawContent(newContent)
    setSaving(true)
    try {
      await WriteConfigFile(serverId, 'server.properties', newContent)
    } catch (e) {
      setError(errMsg(e))
      load()
    } finally {
      setSaving(false)
    }
  }

  if (error) {
    return (
      <div className="flex flex-1 flex-col items-start gap-2">
        <span className="text-text-muted">Could not read server.properties</span>
        <Button onClick={load}>Retry</Button>
      </div>
    )
  }

  if (!rawContent) return <span className="text-text-muted">Loading…</span>

  // The first line only: the second is the server list's, and one line is
  // what a glance has room for.
  const motd = (props.motd ?? '').split('\\n')[0]

  return (
    <>
      {saving && <TileMeta>Saving…</TileMeta>}
      <div className="flex shrink-0 items-center gap-2">
        <span className="min-w-0 flex-1" aria-label={decodeEscapes(motd).replace(/§./g, '')}>
          <FadeText>
            <MotdPreviewLine raw={motd} placeholder="A Minecraft Server" />
          </FadeText>
        </span>
        {shape !== 'strip' && shape !== 'column' && (
          <IconButton onClick={load} label="Reload from disk" className="-my-1">
            <Icon icon={RotateCw} size="sm" />
          </IconButton>
        )}
      </div>

      <ul
        ref={strip ? undefined : measure}
        aria-label="Server properties"
        className={`m-0 grid min-h-0 flex-1 list-none content-start gap-x-6 gap-y-1 overflow-hidden p-0 ${COLUMNS[shape]}`}
      >
        {shown.map((key) => {
          const schema = PROPERTIES_SCHEMA[key]
          const type: FieldType = schema?.type === 'motd' ? 'string' : (schema?.type ?? 'string')
          const options = schema?.options
          const rawVal = props[key] ?? ''

          return (
            <PropCell
              key={key}
              propKey={key}
              label={schema?.label ?? key}
              type={type}
              rawVal={rawVal}
              options={options}
              editing={editingKey === key}
              editValue={editValue}
              saving={saving}
              onStartEdit={() => {
                setEditingKey(key)
                setEditValue(rawVal)
              }}
              onEditChange={setEditValue}
              onEditCommit={() => {
                commit(key, editValue)
                setEditingKey(null)
              }}
              onEditCancel={() => setEditingKey(null)}
              onToggle={() => commit(key, rawVal === 'true' ? 'false' : 'true')}
              onCycle={() => {
                if (!options) return
                const idx = options.indexOf(rawVal)
                commit(key, options[(idx + 1) % options.length])
              }}
            />
          )
        })}
        {more > 0 && <li className="text-text-muted flex h-10 items-center">{more} more</li>}
      </ul>
    </>
  )
}
