import type { InstalledMod, ModUpdateInfo } from './useMods'

export type SortKey = 'name' | 'date' | 'size'
export type StatusFilter = 'all' | 'enabled' | 'disabled'
export type SourceFilter = 'all' | 'modrinth' | 'curseforge' | 'local'

export interface ListView {
  search: string
  sort: SortKey
  status: StatusFilter
  source: SourceFilter
}

/** The file as it is when on: a disabled one carries a `.disabled` suffix the toggle adds and removes. */
export const bareName = (fileName: string) => fileName.replace(/\.disabled$/, '')

const byName = (a: InstalledMod, b: InstalledMod) =>
  a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })

export function visibleMods(mods: readonly InstalledMod[], view: ListView): InstalledMod[] {
  const q = view.search.toLowerCase()
  return mods
    .filter((m) => {
      if (view.status === 'enabled' && !m.enabled) return false
      if (view.status === 'disabled' && m.enabled) return false
      if (view.source !== 'all' && m.source !== view.source) return false
      return !q || m.displayName.toLowerCase().includes(q) || m.fileName.toLowerCase().includes(q)
    })
    .sort((a, b) => {
      if (view.sort === 'name') return byName(a, b)
      if (view.sort === 'size') return b.sizeBytes - a.sizeBytes
      // Newest first; a file with no known date (0) sinks to the bottom.
      if (a.installedAt === 0 && b.installedAt === 0) return 0
      if (a.installedAt === 0) return 1
      if (b.installedAt === 0) return -1
      return b.installedAt - a.installedAt
    })
}

/** The dashboard face's order: what has an update first, then by name. */
export function faceOrder(
  mods: readonly InstalledMod[],
  updates: Record<string, ModUpdateInfo>,
): InstalledMod[] {
  const has = (m: InstalledMod) => (updates[m.fileName]?.updateAvailable ? 1 : 0)
  return [...mods].sort((a, b) => has(b) - has(a) || byName(a, b))
}

/** What each file was like when the server started: the reference a pending change is measured from. */
export type Baseline = Map<string, { enabled: boolean; projectId: string }>

export function snapshot(mods: readonly InstalledMod[]): Baseline {
  return new Map(
    mods.map((m) => [bareName(m.fileName), { enabled: m.enabled, projectId: m.projectId }]),
  )
}

export type PendingKind = 'added' | 'updated' | 'enabled' | 'disabled'

export interface Pending {
  mod: InstalledMod
  kind: PendingKind
}

/**
 * What has changed since the baseline and takes effect at the next start.
 * `removed` counts files that are gone: there is nothing left to list or undo.
 */
export function pendingChanges(
  baseline: Baseline,
  mods: readonly InstalledMod[],
): { pending: Pending[]; removed: number } {
  const now = new Set(mods.map((m) => bareName(m.fileName)))
  const pending: Pending[] = []
  for (const mod of mods) {
    const before = baseline.get(bareName(mod.fileName))
    if (!before) {
      // An update installs the new file and removes the old one, so the same
      // project turns up under a name the baseline has and the list no longer does.
      const replaced =
        !!mod.projectId &&
        [...baseline].some(([name, b]) => b.projectId === mod.projectId && !now.has(name))
      pending.push({ mod, kind: replaced ? 'updated' : 'added' })
    } else if (before.enabled !== mod.enabled) {
      pending.push({ mod, kind: mod.enabled ? 'enabled' : 'disabled' })
    }
  }
  const replacedNames = new Set(
    pending
      .filter((p) => p.kind === 'updated')
      .flatMap((p) =>
        [...baseline]
          .filter(([name, b]) => b.projectId === p.mod.projectId && !now.has(name))
          .map(([name]) => name),
      ),
  )
  let removed = 0
  for (const name of baseline.keys()) if (!now.has(name) && !replacedNames.has(name)) removed++
  return { pending, removed }
}
