// The bubble for a graph's failed run. Raised from App for every run, scheduled
// or not, and reopened from the editor's toolbar, so both name it the same way.
export const scheduleRunToastKey = (graphId: string) => `scheduler:run:${graphId}`

export const EVENTS = {
  LOG_LINE: 'log:line',
  SERVER_STARTED: 'server:started',
  SERVER_STOPPED: 'server:stopped',
  EULA_REQUIRED: 'server:eula-required',
  SERVER_STATUS: 'server:status',
  SERVER_STATE: 'server:state',
  STATS_SNAPSHOT: 'stats:snapshot',
  PLAYER_JOINED: 'player:joined',
  PLAYER_LEFT: 'player:left',
  BACKUP_STARTED: 'backup:started',
  BACKUP_PROGRESS: 'backup:progress',
  BACKUP_COMPLETED: 'backup:completed',
  BACKUP_FAILED: 'backup:failed',
  RESTORE_COMPLETED: 'backup:restore-completed',
  RESTORE_FAILED: 'backup:restore-failed',
  AUTOSAVE_STUCK: 'server:autosave-stuck',
  SCHEDULE_RUN_STARTED: 'schedule:run-started',
  SCHEDULE_NODE_STARTED: 'schedule:node-started',
  SCHEDULE_NODE_FINISHED: 'schedule:node-finished',
  SCHEDULE_RUN_FINISHED: 'schedule:run-finished',
  SCHEDULE_NOTIFY: 'schedule:notify',
  SCHEDULE_NEXT_RUNS: 'schedule:next-runs',
  MOD_INSTALL_STARTED: 'mod:install-started',
  MOD_INSTALL_PROGRESS: 'mod:install-progress',
  MOD_INSTALLED: 'mod:installed',
  MOD_INSTALL_FAILED: 'mod:install-failed',
  MOD_CHANGED: 'mod:changed',
  MOD_SYNC_CHANGED: 'mod:sync-changed',
  MOD_SOURCES_CHANGED: 'mod:sources-changed',
  INSTALL_STARTED: 'install:started',
  INSTALL_LOG: 'install:log',
  INSTALL_FINISHED: 'install:finished',
  INSTALL_FAILED: 'install:failed',
  LOADER_UPDATE_STARTED: 'loader:update-started',
  LOADER_UPDATE_FINISHED: 'loader:update-finished',
  LOADER_UPDATE_FAILED: 'loader:update-failed',
  UPDATE_PROGRESS: 'update:progress',
  COMMANDS_CHANGED: 'commands:changed',
  REMOTE_CHANGED: 'remote:changed',
  REMOTE_STEPUP: 'remote:stepup',
} as const

// Every tile the app registers, and the set a fresh install starts with (see
// stores/useLayoutStore.ts). Kept as one list so the default tile set and the
// presets below that place every tile cannot drift apart.
export const ALL_TILE_IDS = [
  'console',
  // The Overview tile. Its id stays 'stats' because it is persisted verbatim
  // here, in the presets below, and in three JSON files under the app data dir
  // — see the comment on its entry in `tiles/registry.ts`.
  'stats',
  'players',
  'quick-commands',
  'performance',
  'scheduler',
  'worlds',
  'backups',
  'server-config',
  'notifications',
  'mods',
] as const

// The built-in layouts, on the twelve-by-twelve grid of lib/grid.ts, as drawn
// on the Layout boards in docs/design/app/tile-sizes. Each names exactly the
// tiles it puts on the dashboard; a tile a layout leaves out stays in the
// menu, marked there as not placed.
const preset = (
  name: string,
  cells: Array<[id: string, x: number, y: number, w: number, h: number]>,
) => ({
  name,
  layout: JSON.stringify({ grid: 12, items: cells.map(([i, x, y, w, h]) => ({ i, x, y, w, h })) }),
})

export const DEFAULT_LAYOUT_PRESETS = [
  preset('Default', [
    ['console', 0, 0, 6, 7],
    ['notifications', 0, 7, 6, 3],
    ['backups', 0, 10, 3, 2],
    ['mods', 3, 10, 3, 2],
    ['quick-commands', 6, 0, 3, 4],
    ['players', 6, 4, 3, 4],
    ['server-config', 6, 8, 3, 4],
    ['stats', 9, 0, 3, 3],
    ['performance', 9, 3, 3, 3],
    ['scheduler', 9, 6, 3, 3],
    ['worlds', 9, 9, 3, 3],
  ]),
  preset('Console Focus', [
    ['console', 0, 0, 8, 12],
    ['stats', 8, 0, 4, 3],
    ['quick-commands', 8, 3, 4, 5],
    ['players', 8, 8, 4, 4],
  ]),
  preset('Compact', [
    ['console', 0, 0, 4, 6],
    ['notifications', 0, 6, 4, 3],
    ['server-config', 0, 9, 4, 3],
    ['quick-commands', 4, 0, 4, 3],
    ['stats', 4, 3, 4, 3],
    ['performance', 4, 6, 4, 3],
    ['players', 4, 9, 4, 3],
    ['worlds', 8, 0, 4, 3],
    ['scheduler', 8, 3, 4, 3],
    ['backups', 8, 6, 4, 3],
    ['mods', 8, 9, 4, 3],
  ]),
  preset('Essentials', [
    ['stats', 0, 0, 4, 4],
    ['performance', 4, 0, 4, 4],
    ['players', 8, 0, 4, 4],
    ['console', 0, 4, 8, 8],
    ['quick-commands', 8, 4, 4, 4],
    ['notifications', 8, 8, 4, 4],
  ]),
]

// Mirrors loaderTargetFolder() in backend/services/modservice.go
export const PLUGIN_LOADERS = ['paper', 'spigot', 'bukkit', 'purpur', 'velocity'] as const
