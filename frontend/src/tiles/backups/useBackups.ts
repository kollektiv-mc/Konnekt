import { useEffect, useState, useCallback } from 'react'
import { EventsOn } from '../../../wailsjs/runtime/runtime'
import {
  ListBackups,
  CreateBackup,
  BackupWorld,
  RestoreBackup,
  DeleteBackup,
  UpdateBackupMeta,
  OpenBackupDir,
} from '../../../wailsjs/go/main/App'
import type { models } from '../../../wailsjs/go/models'
import { EVENTS } from '../../lib/constants'
import { useProcessesStore } from '../../stores/useProcessesStore'
import { errMsg } from '../../lib/ipc'

export type Backup = models.Backup

interface BackupsState {
  backups: Backup[]
  loading: boolean
  listError: string | null
  creating: boolean
  creatingFilename: string | null
  actionError: string | null
  refresh: () => Promise<void>
  create: () => Promise<void>
  createWorld: (name: string) => Promise<void>
  restore: (filename: string) => Promise<void>
  remove: (filename: string) => Promise<void>
  updateMeta: (filename: string, displayName: string, tags: string[]) => Promise<void>
  openDir: () => Promise<void>
}

export function useBackups(serverId: string): BackupsState {
  const [backups, setBackups] = useState<Backup[]>([])
  const [loading, setLoading] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  // Sourced from the app-global process store (not local refs) so the
  // in-progress marker survives tile unmount/remount (close+reopen,
  // compact <-> maximized transitions).
  const creatingFilename = useProcessesStore((s) => {
    const p = s.processes[serverId]
    return p && p.status === 'running' ? (p.filename ?? null) : null
  })

  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true)
      setListError(null)
      try {
        const result = ((await ListBackups(serverId)) as Backup[]) ?? []
        setBackups(result)
      } catch (e) {
        setListError(errMsg(e))
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [serverId],
  )

  // A full-server and a single-world backup share the creating flag, the error
  // banner and the refetch; only the binding differs.
  const runCreate = useCallback(
    async (call: () => Promise<unknown>) => {
      setCreating(true)
      setActionError(null)
      try {
        await call()
        await refresh()
      } catch (e) {
        setActionError(errMsg(e))
      } finally {
        setCreating(false)
      }
    },
    [refresh],
  )

  const create = useCallback(() => runCreate(() => CreateBackup(serverId)), [serverId, runCreate])

  const createWorld = useCallback(
    (name: string) => runCreate(() => BackupWorld(serverId, name)),
    [serverId, runCreate],
  )

  const restore = useCallback(
    async (filename: string) => {
      setActionError(null)
      try {
        await RestoreBackup(serverId, filename)
      } catch (e) {
        setActionError(errMsg(e))
      }
    },
    [serverId],
  )

  const remove = useCallback(
    async (filename: string) => {
      setActionError(null)
      try {
        await DeleteBackup(serverId, filename)
        await refresh()
      } catch (e) {
        setActionError(errMsg(e))
      }
    },
    [serverId, refresh],
  )

  const updateMeta = useCallback(
    async (filename: string, displayName: string, tags: string[]) => {
      setActionError(null)
      try {
        const updated = (await UpdateBackupMeta(serverId, filename, displayName, tags)) as Backup
        setBackups((prev) => prev.map((b) => (b.filename === filename ? updated : b)))
      } catch (e) {
        setActionError(errMsg(e))
      }
    },
    [serverId],
  )

  const openDir = useCallback(async () => {
    try {
      await OpenBackupDir(serverId)
    } catch (e) {
      setActionError(errMsg(e))
    }
  }, [serverId])

  useEffect(() => {
    // Event-driven, not polled: every backend path that changes the backup set
    // emits (backup.go's create/restore/fail emits, including the scheduler's
    // Backup().CreateBackup). This mount fetch covers the remount case a poll
    // used to — compact ↔ maximized transitions create a new hook instance.
    // Silent=true on event refreshes so they never flash a loading state, which
    // would blank the list.
    refresh()

    let c1: (() => void) | undefined
    let c2: (() => void) | undefined
    let c3: (() => void) | undefined
    try {
      // Refresh list on backup/restore events. Notifications live in App.tsx
      // to avoid duplicates from React 18 Strict Mode double-effect runs.
      // creatingFilename itself is derived from useProcessesStore, which the
      // same events already update (see App.tsx) — no local bookkeeping needed here.
      // These already carry a serverID; they just were not read (#234). A
      // backup finishing on another server refetched this one's list for
      // nothing. An absent or empty id still refreshes, matching useMods.
      const mine = (p?: { serverID?: string }) => !p?.serverID || p.serverID === serverId
      c1 = EventsOn(EVENTS.BACKUP_COMPLETED, (p?: { serverID?: string }) => {
        if (mine(p)) refresh(true)
      })
      c2 = EventsOn(EVENTS.RESTORE_COMPLETED, (p?: { serverID?: string }) => {
        if (mine(p)) refresh(true)
      })
      c3 = EventsOn(EVENTS.BACKUP_FAILED, (p?: { serverID?: string }) => {
        if (mine(p)) refresh(true)
      })
    } catch {
      /* Wails runtime unavailable in dev without backend */
    }

    return () => {
      c1?.()
      c2?.()
      c3?.()
    }
  }, [serverId, refresh])

  return {
    backups,
    loading,
    listError,
    creating,
    creatingFilename,
    actionError,
    refresh,
    create,
    createWorld,
    restore,
    remove,
    updateMeta,
    openDir,
  }
}
