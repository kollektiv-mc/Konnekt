import { useState } from 'react'
import type { ConfigFile } from '../../types'
import { FadeText } from '../../components/ui/FadeText'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import { Panel } from '../../components/ui/Panel'
import { TextInput } from '../../components/ui/TextInput'
import { ChevronDown, ChevronRight, RotateCw } from '../../lib/icons'

interface RowProps {
  file: ConfigFile
  selected: boolean
  dirty: boolean
  indent?: boolean
  onClick: () => void
}

function FileRow({ file, selected, dirty, indent, onClick }: RowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`hover:bg-hover flex w-full shrink-0 cursor-pointer items-center gap-2 py-2 pr-3 text-left ${
        indent ? 'pl-6' : 'pl-3'
      } ${selected ? 'bg-hover' : ''}`}
    >
      <span className="min-w-0 flex-1">
        <FadeText>{file.name}</FadeText>
      </span>
      {dirty && <span aria-label="Unsaved" role="img" className="bg-warning size-1.5 shrink-0" />}
    </button>
  )
}

function GroupLabel({ children }: { children: string }) {
  return <span className="text-text-muted shrink-0 px-3 pt-3 pb-1.5">{children}</span>
}

interface SourceProps {
  source: string
  files: ConfigFile[]
  selectedRelPath: string | null
  dirtyPath: string | null
  onSelect: (p: string) => void
}

/** The files of one mod or plugin, folded under its name. */
function SourceGroup({ source, files, selectedRelPath, dirtyPath, onSelect }: SourceProps) {
  const [open, setOpen] = useState(files.some((f) => f.relPath === selectedRelPath))
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="text-text-secondary hover:bg-hover flex w-full shrink-0 cursor-pointer items-center gap-1.5 px-3 py-2 text-left"
      >
        <Icon icon={open ? ChevronDown : ChevronRight} size="xs" className="text-text-muted" />
        <span className="min-w-0 flex-1">
          <FadeText>{source}</FadeText>
        </span>
        <span className="text-text-muted">{files.length}</span>
      </button>
      {open &&
        files.map((f) => (
          <FileRow
            key={f.relPath}
            file={f}
            indent
            selected={f.relPath === selectedRelPath}
            dirty={f.relPath === dirtyPath}
            onClick={() => onSelect(f.relPath)}
          />
        ))}
    </>
  )
}

function groupBySource(list: ConfigFile[]): Map<string, ConfigFile[]> {
  const map = new Map<string, ConfigFile[]>()
  for (const f of list) {
    const key = f.source || ''
    map.set(key, [...(map.get(key) ?? []), f])
  }
  return map
}

interface Props {
  files: ConfigFile[]
  selectedRelPath: string | null
  dirtyPath: string | null
  loading: boolean
  error: string | null
  search: string
  onSearch: (q: string) => void
  onSelect: (relPath: string) => void
  onRefresh: () => void
}

const GROUPS = [
  { category: 'server', label: 'Server' },
  { category: 'plugins', label: 'Plugins' },
  { category: 'mods', label: 'Mods' },
] as const

export function FileList({
  files,
  selectedRelPath,
  dirtyPath,
  loading,
  error,
  search,
  onSearch,
  onSelect,
  onRefresh,
}: Props) {
  const q = search.toLowerCase()
  const filtered = q
    ? files.filter((f) => f.name.toLowerCase().includes(q) || f.relPath.toLowerCase().includes(q))
    : files

  const row = (f: ConfigFile) => (
    <FileRow
      key={f.relPath}
      file={f}
      selected={f.relPath === selectedRelPath}
      dirty={f.relPath === dirtyPath}
      onClick={() => onSelect(f.relPath)}
    />
  )

  let status: { text: string; danger?: boolean } | null = null
  if (loading) status = { text: 'Scanning…' }
  else if (error) status = { text: error, danger: true }
  else if (files.length === 0) status = { text: 'No config files found' }
  else if (filtered.length === 0) status = { text: 'No matches' }

  return (
    <Panel as="nav" aria-label="Config files" className="w-full py-2">
      <div className="flex shrink-0 items-center justify-between pr-3">
        <h1 className="m-0 px-3 pt-2 pb-1 text-sm font-semibold">Config</h1>
        <IconButton onClick={onRefresh} label="Reload file list">
          <Icon icon={RotateCw} size="sm" />
        </IconButton>
      </div>
      <div className="shrink-0 px-3 pt-2">
        <TextInput
          label="Search files"
          placeholder="Search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="w-full"
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {status && (
          <p
            className={`m-0 px-3 py-3 break-all ${status.danger ? 'text-danger' : 'text-text-muted'}`}
          >
            {status.text}
          </p>
        )}
        {GROUPS.map(({ category, label }) => {
          const group = filtered.filter((f) => f.category === category)
          if (group.length === 0) return null
          const bySource = groupBySource(group)
          return (
            <div key={category} className="flex flex-col">
              <GroupLabel>{label}</GroupLabel>
              {(bySource.get('') ?? []).map((f) => row(f))}
              {Array.from(bySource.entries())
                .filter(([src]) => src !== '')
                .map(([source, list]) => (
                  <SourceGroup
                    key={source}
                    source={source}
                    files={list}
                    selectedRelPath={selectedRelPath}
                    dirtyPath={dirtyPath}
                    onSelect={onSelect}
                  />
                ))}
            </div>
          )
        })}
      </div>
    </Panel>
  )
}
