import { create } from 'zustand'
import type { ServerStatus, Player } from '../types'

interface ServerStore {
  status: ServerStatus
  /**
   * Whether the last status fetch or push actually reached the backend.
   *
   * Three axes, three different questions: `reachable` says the backend
   * answered at all, `status.running` says a live server process exists (true
   * through starting, running and stopping), and `status.state` refines that
   * into the lifecycle phase (offline | starting | running | stopping, #108).
   * A stopped server is reachable and reports `running: false`, while an
   * unreachable backend reports nothing at all and leaves `status` holding
   * whatever was last known. Tiles that render "nothing here" need to tell those
   * apart or they show an unreachable server as a healthy, idle one
   * (HEALTH_LOG.md, 2026-08-20).
   *
   * Optimistic at startup: `true` until a call actually fails, so the UI does
   * not flash an error banner during the first fetch.
   */
  reachable: boolean
  players: Player[]
  /** Which servers have a live process, by server id: every server's, not only the selected one's. */
  runningById: Record<string, boolean>
  setStatus: (status: ServerStatus) => void
  /** Applies a server:state push, which carries only the phase. */
  setServerState: (state: string) => void
  setReachable: (reachable: boolean) => void
  setPlayers: (players: Player[]) => void
  setRunning: (serverId: string, running: boolean) => void
  /**
   * Drops back to the defaults, for a switch to a server nothing is known about
   * yet (#234). `reachable` stays optimistic for the same reason it starts that
   * way: the backend has not failed, it has not been asked.
   */
  reset: () => void
}

const defaultStatus: ServerStatus = {
  running: false,
  state: 'offline',
  uptime: '0s',
  players: 0,
  maxPlayers: 20,
  tps: 20,
  ramUsed: 0,
  ramTotal: 2048,
}

export const useServerStore = create<ServerStore>((set) => ({
  status: defaultStatus,
  reachable: true,
  players: [],
  runningById: {},
  setStatus: (status) => set({ status }),
  setServerState: (state) => set((s) => ({ status: { ...s.status, state } })),
  setReachable: (reachable) => set({ reachable }),
  setPlayers: (players) => set({ players }),
  setRunning: (serverId, running) =>
    set((s) =>
      s.runningById[serverId] === running
        ? s
        : { runningById: { ...s.runningById, [serverId]: running } },
    ),
  reset: () => set({ status: defaultStatus, reachable: true, players: [] }),
}))
