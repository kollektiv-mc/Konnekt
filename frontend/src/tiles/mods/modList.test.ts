import { describe, it, expect } from 'vitest'
import { faceOrder, pendingChanges, snapshot, visibleMods } from './modList'
import type { InstalledMod } from './useMods'

const mod = (name: string, extra: Partial<InstalledMod> = {}) =>
  ({
    fileName: `${name}.jar`,
    displayName: name,
    enabled: true,
    source: 'modrinth',
    projectId: name,
    sizeBytes: 1,
    installedAt: 1,
    ...extra,
  }) as InstalledMod

const view = { search: '', sort: 'name' as const, status: 'all' as const, source: 'all' as const }

describe('visibleMods', () => {
  it('filters by status and sorts by name', () => {
    const mods = [mod('b'), mod('c', { enabled: false }), mod('a')]
    expect(visibleMods(mods, view).map((m) => m.displayName)).toEqual(['a', 'b', 'c'])
    expect(visibleMods(mods, { ...view, status: 'disabled' }).map((m) => m.displayName)).toEqual([
      'c',
    ])
  })

  it('sinks files with no known date when sorting by date', () => {
    const mods = [mod('a', { installedAt: 0 }), mod('b', { installedAt: 5 })]
    expect(visibleMods(mods, { ...view, sort: 'date' })[0].displayName).toBe('b')
  })
})

describe('faceOrder', () => {
  it('puts mods with an update first', () => {
    const updates = { 'b.jar': { fileName: 'b.jar', updateAvailable: true } } as never
    expect(faceOrder([mod('a'), mod('b')], updates)[0].displayName).toBe('b')
  })
})

describe('pendingChanges', () => {
  const base = snapshot([mod('a'), mod('b'), mod('gone')])

  it('reports added, toggled and removed files', () => {
    const now = [mod('a', { enabled: false, fileName: 'a.jar.disabled' }), mod('b'), mod('new')]
    const { pending, removed } = pendingChanges(base, now)
    expect(pending.map((p) => [p.mod.displayName, p.kind])).toEqual([
      ['a', 'disabled'],
      ['new', 'added'],
    ])
    expect(removed).toBe(1)
  })

  it('reads a replaced file of the same project as an update', () => {
    const now = [mod('a'), mod('gone2', { projectId: 'gone' }), mod('b')]
    const { pending, removed } = pendingChanges(base, now)
    expect(pending.map((p) => p.kind)).toEqual(['updated'])
    expect(removed).toBe(0)
  })
})
