# Konnekt — Feature Roadmap

Direction and sequencing. Individual Beta and Remote Access tasks live in
[GitHub Issues](../../issues) — this file does not track those as a checklist
anymore; match on the issue, not on a line here.

The Alpha section below is kept in full as shipped history and technical
reference: what exists, how it's built, and where. It predates the
GitHub-Issues convention and isn't being rewritten to fit it — Alpha is
complete, so there's nothing left to extract.

Note: some Beta features (Settings page, theme toggle, desktop notifications)
were shipped early during Alpha. Their status below reflects reality.

---

## Status legend (Alpha section only)

- `[ ]` Not started
- `[x]` Complete
- `[~]` Partial / placeholder

---

## Alpha — complete

### Core infrastructure

- [x] Wails v2 app scaffold (Go + React + TypeScript + Vite)
- [x] Tailwind CSS v4 design system (dark, #05060a base, #4ade80 accent),
      backed by the generated token layer in `frontend/src/styles/`
- [x] Custom scrollbar (4px, dark minimal, matches design scheme)
- [x] Mouse-wheel scrolling on Firefox's spring physics (Settings > Appearance, on by default)
- [x] Satoshi (display), Excon (titles) and Ranade (body) webfonts; mono is the
      native OS stack. JetBrains Mono and Inter were the original plan and were
      never shipped. The webfont files were later removed for licensing (#442):
      the families stay first in the stacks, which fall back to system faces
- [x] Startup splash screen: the Konnekt mark builds itself (the block spins in, the node draws the orbit) and fades, 1.45s once the dashboard's mount has settled (at most 0.7s); the finished mark held 0.6s under reduced motion
- [x] Tile layout system (react-grid-layout, drag, resize, snap)
- [x] Font choice per `--font-*` token (Settings > Appearance, desktop only):
      installed families suggested from a Go listing of the platform font
      directories, any typed name accepted, empty is the default (#444)
- [x] Tile crate (inactive tiles panel, add/remove from canvas)
- [x] Tile scale and maximise
  - [x] Maximise button in tile header: expands tile to fill the canvas area as an overlay
  - [x] Restore button returns tile to its previous grid position and size
  - [x] Only one tile maximised at a time; closing restores the previous layout
  - [x] Smooth open/close animations: opacity fade on both flip-transform and fallback paths
  - (maximise lives in tiles/TileWrapper + Dashboard animations)
- [x] Layout presets (save, restore, delete named layouts)
- [x] Default presets: "Default", "Console Focus", "Compact", "Essentials"
- [x] Persistence via Go JSON files (~/.config/konnekt/)
- [x] All IPC bindings generated via wails generate module
- [x] Typed IPC error handling — per-store / per-tile-hook `loading`/`error`
  state. (A shared `useWailsCall()` hook shipped here first and was removed
  unused; see `.claude/rules/ipc.md`.)

### Server management

- [x] Start server (spawn Java process with configurable JVM args)
- [x] Stop server (clean process shutdown)
- [x] Restart server
- [x] Send command (write to process stdin)
- [x] Multi-server instance support — multiple saved server *configs*, one
  running at a time. `ServerService` is a singleton holding a single process,
  console buffer and player map; `Start` refuses while another server runs.
  Running several concurrently is [issue #57](../../issues/57), not Alpha scope.
- [x] Server config storage (name, jar path, JVM args, working dir per server)
- [x] Add / remove server instances from sidebar
- [x] EULA acceptance prompt
  - Detects "eula.txt" in log stream, emits server:eula-required event
  - Amber modal with EULA link (opens system browser), Accept & Restart, Dismiss
  - On accept: writes eula=true to {workingDir}/eula.txt then restarts server
- [x] GetPlayers — log-based player tracking
  - Parses "joined the game" / "left the game" from log stream via regex
  - Thread-safe in-memory map; cleared on server stop
  - Emits player:joined and player:left events for future Notifications tile
  - Ping omitted (requires RCON); GetPlayers() returns live list

### Tiles — implemented

- [x] Console tile (live log streaming, auto-scroll, pause on scroll up,
  command input, clear console button)
- [x] Stats tile (status, players online, TPS with colour banding,
  RAM used/total with progress bar, uptime)
  - All values live: TPS via RCON (log-based fallback), RAM via gopsutil RSS,
    player count from log-parsed in-memory map; all served by GetServerStatus()
- [x] Quick commands tile (start, stop, restart, save-all, list, set day,
  clear weather, freeze time, kick/ban with modal, custom commands)

### Tiles — remaining alpha

- [x] Players tile
  
  - Every player the server knows, with last seen and the sessions Konnekt recorded
  - Kick, ban, op, whitelist and IP bans, each confirmed by the server's own lists (#951)
  - Roles from Frangfurd Roles; LuckPerms is open (#952)

- [x] Performance tile
  
  - Time-series chart of TPS, RAM, CPU (last 1 hour)
  - Go: StatsService ring buffer, 360 snapshots at 10s intervals, emits stats:snapshot
  - Frontend: recharts ComposedChart, dual Y-axes, compact + expanded views with
    sortable summary table and toggle-able series; GetStatsHistory() for initial load

- [x] Scheduler tile - Node Graph Interface
  - React Flow visual editor (Phase 2a): drag/drop palette, generic BlockNode renderer,
    control edges (solid) + data edges (dashed), isValidConnection rejects cross-kind wiring,
    NodeConfigPanel with per-type widgets + "wired" badge, multi-select (left-drag box),
    pan on middle mouse, delete selected, graph CRUD + enable toggle + Run now
  - Backend engine: BFS execution, concurrency guard (one run per graph), resolveDataInputs
    overlays wired edge values onto config; 17 native blocks + JSON manifest loader
  - Triggers: playerJoined/Left, serverStopped, backupCompleted/Failed, tpsThreshold,
    interval, timeOfDay, cron
  - Actions: consoleCommand, rcon, serverStart/Stop/Restart, backup, httpRequest, delay
  - Control: condition (onTrue/onFalse)
  - Notify: notify block fully wired — backend emits schedule:notify, frontend listener
    routes to emitNotification with info/warn/error kinds
  - Data category: serverAttribute (TPS/playerCount/RAM/running), randomNumber, constValue,
    mathOp (+/-/*/div/mod) — all wire into condition.left/right or any wirable field
  - Persistence to ~/.config/konnekt/scheduler.json; run history (200 records in-memory)
  - [x] Graph entrance animation on maximize: nodes stagger-fade in, edges draw in
    via AnimatedEdge (SVG pathLength stroke-dashoffset technique); handle re-measurement
    deferred until after animations so connections land at correct positions
  - [x] Phase 2b complete:
    - Live node highlighting: GraphEditor subscribes to schedule:run/node events,
      pulses the running node (accent glow), colors finished nodes green/red, and
      lights fired control edges in accent; auto-clears ~2.4s after run finishes.
    - Run history persisted to ~/.config/konnekt/scheduler-history.json (load on
      startup, capped at 200; addHistory writes a snapshot outside the lock).
    - Cycle visualization: detectControlCycles() statically flags nodes/edges in a
      control-flow loop (amber) — warns before a run aborts on the maxNodesPerRun guard.
    - Next-run in compact summary: backend NextRuns() computes the next fire time for
      interval/timeOfDay/cron triggers (GetScheduleNextRuns, polled every 30s); summary
      shows per-graph "in 5m/2h/3d" + a soonest "next run" footer.

- [x] Worlds tile - 3D Solar-System World Manager
  - 3-level navigation: Galaxy (L0) → World system (L1) → Floating HUD card (L2)
  - L0: central Sun = server, each world save orbits it; active world wears rings;
    per-planet proximity push to the cursor, inside `Planet.tsx`'s `useFrame`.
  - L1: overworld is the central body, nether/the_end are moons; OrbitControls.
  - L2: WorldHud (drei Html) anchored to the clicked body — metadata from level.dat
    (NBT reader: version, mode, difficulty, seed, last-played), size, modified, path;
    Set-active with 3-way confirm when running (Stop+restart / Stop only / Cancel),
    per-world Backup (reuses BackupService + shared progress bar), Open folder,
    Rename, Duplicate, Delete.
  - Backend: WorldService (ListWorlds, SetActiveWorld, DeleteWorld, RenameWorld,
    DuplicateWorld, OpenWorldFolder, BackupWorld); built-in NBT reader (nbt.go,
    no new Go dependency); groups Paper/Spigot siblings + vanilla DIM-1/DIM1.
  - Compact summary: world count, active world name, per-world size list.
  - three.js + @react-three/fiber + @react-three/drei; lazy-loaded so the bundle
    only ships when the tile is maximized.

- [x] Backups tile
  - [x] Manual backup button (zip full server dir → {dataDir}/backups/{serverID}/)
  - [x] Save-flush coordination: issues save-off/save-all/save-on via RCON when the server is running so the zip is consistent
  - [x] Backup list with timestamp, size, restore and delete actions; summary view when not maximised (BackupsSummary)
  - [x] Live progress UI: backup:started/progress events drive a shared ActiveProcesses bar (useProcessesStore) + BackupRunningDialog
  - [x] Restore backup (refuses while server running, safe extract-then-swap, rolls back on failure)
  - [x] Notifications: backup:completed / backup:failed events + emitNotification
  - [x] Path-traversal validation on all filename inputs
  - [x] Scheduled backups — delivered via the Scheduler tile (interval/timeOfDay/cron
    trigger → backup action block), rather than a dedicated config here
  - Go: BackupService (backup.go — ListBackups, CreateBackup, RestoreBackup, DeleteBackup); models/backup.go; frontend tiles/backups/useBackups.ts

- [x] Server Config tile  *(shipped as a general config-file editor; diverged from original spec)*
  
  - [x] File list of editable config files (server.properties, JSON, YAML, TOML)
  - [x] Form-based key/value editor with typed widgets (parsers in tiles/config/form/)
  - [x] Raw text editor with dirty-tracking, save, revert; compact summary when not maximised
  - [x] Save writes directly to the config file; offers restart when server running
  - Go: backend/services/config_editor.go — ListConfigFiles / ReadConfigFile / WriteConfigFile
  - (grouped fields / gamerule editor / MOTD preview moved to Beta — see GitHub Issues)

- [x] Notifications tile
  
  - [x] In-app feed (reverse-chronological, timestamped, colour-coded by kind), clear-all
  - [x] OS desktop notifications too (WebView Notification API, lib/notify.ts)
  - [x] Notification kinds: crash, join, info, warn, error — each with distinct icon + colour
  - [x] Events wired: server started/stopped/crashed, player joined/left,
    backup completed/failed, scheduler notify block (info/warn/error), TPS below
    threshold (<14, edge-triggered with 14/15 hysteresis). Player-left shares the
    "Player join/leave alerts" toggle.
  - Frontend: stores/useNotificationsStore.ts (emitted client-side; no Go NotificationService)

---

## Beta

Do not scaffold or implement these during Alpha (Alpha is done — this note is
historical). Individual Beta tasks are filed in
[GitHub Issues](../../issues), labelled `milestone:beta`.

- **Backups — beta hardening.** Full-server vs world-only snapshots shipped;
  remaining: per-world backup surfacing in the Worlds tile, the "World-specific"
  segment in the Backups tile, a world-specific Scheduler backup action,
  retention/pruning, cancel-in-progress, restore integrity checks, and import
  from an external file.
- **Tiles — beta.** Server Config tile enhancements (grouped fields, gamerule
  editor, MOTD preview), a File explorer tile, an Audit log tile, a Mod/plugin
  manager tile (Modrinth + Hangar + CurseForge), a Player profiles tile, a
  Player skin preview tile. CurseForge search and install shipped ahead of
  Hangar (#253, #254) with the user's own API key, pasted in Settings, Mod
  sources; a release-build key fills the empty slot in
  `backend/services/curseforge_key.go` only if Overwolf approves one for
  Konnekt. Hangar is PaperMC's own plugin repository, the source that covers
  Paper/Velocity plugins Modrinth does not carry.
  SpigotMC is deliberately not on this list, and the reason is under
  "Explicitly out of scope" below.
- **Features — beta.** Public server IP via playit.gg tunnel, extended (24h/7-day)
  performance history, routing desktop notifications through the originally
  planned Wails `runtime.EventsEmit` path, configurable keyboard shortcuts,
  and the Settings page's remaining items (global JVM defaults, backup
  retention policy).
- **Signed and notarised builds.** The published Windows binaries are unsigned,
  so a first launch trips SmartScreen, and an unsigned macOS build would trip
  Gatekeeper the same way. That warning is the loudest trust signal the project
  sends, and it lands before any verification instructions can reach the reader,
  which is why it moved out of the deferred list into Beta. Note it is a *different* problem
  from build provenance: `release.yml` already publishes `checksums.txt` and a
  Sigstore-signed SLSA attestation for every artifact, and `website/download.html`
  tells a reader how to check both. Provenance proves where a binary came from
  once you ask; signing is what stops the OS from warning about it before you do.
- **Scheduler — beta.** Editor quality-of-life on the shipped node graph:
  straight connections with reroute corner points, per-node renaming,
  copy/cut/paste, backdrops and sticky notes, a menu-based toolbar rework,
  graph export/import, floating attribute and node manager panels, AND/OR
  logic for conditions, clearer live progress (trigger countdown bars, delay
  progress, data-node and data-wire highlighting), a far-zoom colored-block
  overview, a resizable minimap, block naming and parameter-copy polish,
  folding the TPS threshold trigger into Read Attribute plus Condition, and
  a block reference on the website.

## Remote access — full dashboard over the web

Expose the entire Konnekt dashboard to a remote browser (phone/laptop) via a
zero-config tunnel, secured with a password + session token. The remote client
is a responsive web page served by the app itself — no native mobile app, no
second frontend build.

**Core idea:** Wails injects `window.go.main.App.*` (IPC) and `window.runtime.*`
(events) into the local WebView. A remote browser has neither. Rather than
rewrite every tile's IPC calls, the frontend detects plain-browser mode and
injects a **shim** that implements those same globals against an embedded HTTP
server. Tiles render remotely with zero per-tile changes (every generated
binding funnels through `window['go']['main']['App'][Method]`).

**Sequencing:** this was planned to wait until every Beta tile had shipped,
on the reasoning that Beta adds the most remote-hostile surface (file explorer,
mod manager, native file I/O) and that auth and the tunnel should land once
against a settled feature set. It was built ahead of that instead, phase by
phase. What the early build costs is what the plan said it would: a Beta tile
that adds a bound method or a native dialog has to be classified in
`remote_methods.go` (a test fails until it is) and, where it opens something
on the desktop, left out of a remote browser. The remote-readiness checklist
under "Adding a tile" below is that cost, per tile.

- [x] **Phase 0 — Event hub refactor**
  - `EventBus` (backend/services/eventbus.go) is now the single emit path; every
    service routes through `bus.Emit(event, data)` instead of calling
    `runtime.EventsEmit` directly. Wired into server.go (log lines, eula, player
    joined/left, server stopped), stats.go (snapshots), backup.go (started/
    progress/completed/failed/restore). The remote WS fan-out seam is marked in
    `Emit()` for Phase 1 — no service bypasses it.

- [x] **Phase 1 — RemoteService** ([#43](../../issues/43)). What is on disk:
  `backend/services/remote.go` (the loopback-only listener, the Host and
  Origin guard, the security headers, the static bundle, `POST /api/rpc`, the
  idle stop), `remote_dispatch.go` (the tiered allowlist dispatcher; no
  reflection over the whole `App`) and `remote_ws.go` (the EventBus over
  `GET /ws`, sequence-numbered with a replay buffer the size of the console's).
  `remote_methods.go` at the root classifies all 94 bound methods, held by
  `remote_methods_test.go`. `EventBus.Tap` is the ordered, synchronous seam
  the mirror needed, which `Subscribe`'s per-call goroutines could not give.
  Built ahead of the sequencing note above because it is tile-agnostic and
  unreachable: nothing starts it, and it refuses every API call until Phase 3
  supplies an authorizer. Phases 3 and 4 are what expose the dashboard, and
  they still wait.

- [x] **Phase 2 — Frontend remote runtime** ([#44](../../issues/44)). What is on
  disk: `lib/remoteRuntime.ts` installs `window.go.main.App` (one function per
  export of the generated bindings, each a `POST /api/rpc`) and
  `window.runtime` (the event registry, fed by `GET /ws`, with `?since=`
  reconnects and a resync when a replay cannot cover the gap), and
  `components/RemoteLoginGate.tsx` is the page a 401 lands on. `main.tsx`
  takes that path only when `isRemoteBrowser()` (a production build with no
  `window.go`), through dynamic imports, so the desktop path is unchanged and
  the entry chunk does not carry either. Unreachable for the same reason as
  Phase 1: nothing starts the listener (Phase 4 and #47) and the gate has no
  `/api/login` to post to until Phase 3, where it reads a 404 or 405 as "does
  not accept sign-ins yet". It also fixed the replay in `remote_ws.go`:
  each `Start` is a new run with a random id, carried in the hello and sent
  back as `?run=` beside `?since=`, so the server decides whether a number is
  its own; a `since` from another run, ahead of the latest or behind an emptied
  buffer reports a gap, and a replay too big for the send buffer is answered
  with one rather than a closed socket.

- [x] **Phase 3 — Auth** ([#45](../../issues/45)). What is on disk:
  `backend/services/remote_auth.go` is the listener's authorizer. One password,
  kept in `remote.json` as an argon2id hash; a backoff keyed on the approved
  device, with one shared bucket for every caller that is not one, since the
  source address is always loopback; device and session tokens of 256 bits
  from `crypto/rand`, kept only as SHA-256 and carried in
  `HttpOnly; Secure; SameSite=Strict` cookies; sessions held in memory, ended
  by an hour's disuse, twelve hours' age, a password change or a revocation,
  which also closes their sockets. A right password from a browser the desktop
  has not approved earns a pending request and a code, not a session:
  `POST /api/login` answers 202, the gate shows the code and polls
  `POST /api/login/wait`, and `ApproveDevice` is what turns it into a session.
  The listener now counts only an authorized request or an accepted sign-in as
  activity, so an unauthenticated visitor cannot hold it open, and bus events
  named `remote:` stay on the desktop. Still unreachable: no bound method sets
  the password, approves a device or starts the listener. Those, the desktop
  prompt and the Settings pane are #47, and until a password exists every
  sign-in is refused.

- [x] **Desktop approval of admin-tier calls** ([#462](../../issues/462)).
  What is on disk: `backend/services/remote_approve.go`. The dispatcher decodes
  an admin call's arguments first, so a call that could not run never asks,
  and then hands `RemoteApprovals.Ask` the device, the method, the allowlist's
  reason and the arguments as sent. The call waits up to a minute on the RPC
  handler's own goroutine; no answer, a no, or the phone hanging up is a 403.
  One call waits per device and four in all, each answered once, with no
  "remember this device". The log names the method and the device and never
  an argument. The desktop answers through `AnswerRemoteApproval`.

- [x] **Authenticator approval of admin-tier calls** ([#529](../../issues/529),
  [#530](../../issues/530), [#531](../../issues/531), [#532](../../issues/532)).
  What is on disk: `remote_totp.go` (RFC 6238 over the standard library) and
  `remote_stepup.go` (enrollment, the code check, backoff and lockout). The
  call keeps waiting as above, now up to 90 seconds; a browser whose session
  made it may answer it with `POST /api/stepup`, the password and a current
  code, in parallel with the desktop. No challenge, grant or resend: the
  waiting entry is the call. MCP calls and connector sign-ins carry no session,
  so only the desktop answers them. No recovery codes: losing the phone falls
  back to desktop approval, and the desktop removes the authenticator.

- [x] **Phase 5 — Remote-mode adaptations** ([#47](../../issues/47)). The
  desktop's half: nine bound methods, all in `neverRemote`, over
  the password, the listener, the devices, the sessions and the answer to an
  admin-tier call; `remote:changed`, which tells the desktop to read
  `GetRemoteAccessState` back and never crosses the wire; Settings > Remote
  Access (`components/settings/RemoteAccessPane.tsx`); `RemotePrompts`, the
  dialog a waiting device or a waiting admin call raises over whatever is
  open; and `RemoteIndicator` in the title bar while the listener runs. The
  listener can be switched on, on loopback only. The browser's half: the
  remote runtime answers for itself what is one person's view rather than
  the host's (the selected server, app settings, the live canvas), so a
  browser neither moves the desktop's nor raises a prompt on it for a
  collapsed nav section; `GET /api/session` tells the page who the desktop
  says it is and which calls wait for approval, and `RemoteBanner` says so
  while one does; `POST /api/logout` and a Sign out in the title bar, where
  the window buttons are not drawn (on a phone, on the home screen); the controls behind native dialogs and
  "open folder" are not drawn either, nor the settings that change how the
  host behaves; `/favicon.ico` is the app icon. A phone gets a layout of
  its own: the menu is the home screen, a tool is a page over it, and a list
  opens its detail as a page (`.claude/rules/frontend-style.md`, Phone layout).

- [x] **Phase 4 — Tunnel transport** ([#46](../../issues/46)). What is on
  disk: `backend/services/tunnel.go` runs Cloudflare's `cloudflared` as a
  child process in quick-tunnel mode and reads the public
  `https://<name>.trycloudflare.com` address off its output. The binary is
  pinned in the source by version, byte size and SHA-256 per platform
  (Windows and Linux; macOS is not built), fetched on first use from the
  release's own URL with redirects held to GitHub's hosts, and hashed again
  before every execution, with `--no-autoupdate` so it stays the file that was
  checked. `BindTunnel` makes the tunnel's hostname one the listener answers to
  only while the tunnel is up, forgets the devices approved on it when it goes
  (a quick tunnel's address is new every time, and a cookie is bound to the
  one it was set on), and stops the tunnel whenever the listener stops, the
  idle stop included. `StartRemoteTunnel` and `StopRemoteTunnel` are the
  desktop's, in `neverRemote`. Settings > Remote Access has the switch, with
  what it means said beside it: the address is public, the sign-in is what
  stands in front of the dashboard, and Cloudflare terminates the TLS. The
  title bar's chip says "public" while it is up. Not run against a real
  `cloudflared` from this repository's tests, which use a stand-in process.

Phases 1 to 5 are on disk. What is left under `milestone:remote-access` is in
[GitHub Issues](../../issues). The security acceptance criteria are § S8 of
`agent_docs/SECURITY_CHECKLIST.md`, checked by `/security-check`.

Settled while building: one app-wide password rather than per-user accounts,
with the approved device as the second factor; and each browser keeps its own
server selection rather than mirroring the desktop's, since every bound method
takes a `serverID` and a browser must not move what the desktop is looking at.

### Claude through MCP

Let Claude (Claude Code, Claude Desktop, claude.ai and the mobile app) observe
and operate the user's servers through the Model Context Protocol, held to the
bar Remote Access already meets. The epic is [#507](../../issues/507); the
acceptance criteria are § S9 of `agent_docs/SECURITY_CHECKLIST.md`.

**Core idea:** MCP is a second client of the Remote Access machinery, not a
second backend. Every tool resolves to one entry of `remote_methods.go` and
runs through `RemoteDispatcher.Invoke`, so the tier check, the per-call log
line, per-server scoping and `neverRemote` hold for Claude as they do for a
phone. Claude reaches nothing the browser remote cannot, and the admin tier is
never exposed to it, approval or not.

**Decided** (planning 2026-10-05, revisited 2026-10-17):

- **Two transports, phased.** Phase A is a local stdio bridge (`konnekt mcp`)
  for Claude Code and Claude Desktop on the machine that runs Konnekt: no
  network, no OAuth. Phase B is Streamable HTTP at `/mcp` on the listener,
  reached through a tunnel, for the hosted Claude apps, which call from
  Anthropic's cloud.
- **A stable address** is a named Cloudflare tunnel on the user's own account
  and a hostname on a domain they own ([#512](../../issues/512)). A quick
  tunnel's hostname is new on every start, and `BindTunnel` forgets the
  devices approved on it when it goes, which is why the phone is asked for a
  new code after every restart today. A subdomain of `konnekt.pages.dev`
  cannot carry this: it is static hosting, Cloudflare routes a tunnel only
  through DNS records in the account that owns the tunnel, and one hostname
  shared by every install would make this project a relay for every user's
  traffic, which is the hosted service "Explicitly out of scope" rules out.
  On a named hostname the approved devices survive a restart, since the reason
  to forget them (a name that never returns) no longer holds.
- **The listener stays up** while a named tunnel is configured and "Allow
  Claude connectors" is on. The thirty-minute idle stop (§ S8.8) would
  otherwise take the tunnel down between Claude's calls, and a connector used
  once a day would find nothing at the address. The title bar's chip shows the
  listener the whole time; the quick tunnel keeps the idle stop as it is.
- **Sign-in is OAuth 2.1** with Konnekt as its own authorization server
  ([#514](../../issues/514)): Client ID Metadata Documents first, Dynamic
  Client Registration as the fallback Claude still takes, PKCE S256, and
  consent on Konnekt's own page with the Remote Access password and the
  desktop's approval, as § S8.6 does for a new device. Access tokens last an
  hour; refresh tokens rotate on every use; a grant ends after thirty days
  unused or ninety days in all, so the desktop is asked again about four times
  a year rather than after every restart. Changing the password revokes every
  grant.
- **Tool power** is read plus a curated operate set
  ([#509](../../issues/509)). A raw console command waits for desktop approval
  on every call, and kick, ban and pardon refuse target selectors, because
  player chat, names and MOTDs are third-party text that lands in Claude's
  context ([#510](../../issues/510)).
- **Out of scope:** Sampling, Roots and Logging (deprecated in MCP
  2026-07-28), MCP prompts, any hosted relay, and per-user accounts.

**Sequencing:** [#508](../../issues/508) (this entry and § S9) first, then the
catalog and the injection guard, the named tunnel, the local bridge, the
endpoint, OAuth, and Settings last, piecewise. The Go MCP SDK
(`github.com/modelcontextprotocol/go-sdk`) is the candidate over a hand-rolled
JSON-RPC layer, decided in the catalog's pull request against
`agent_docs/DEPENDENCIES.md`: v1.8.0 speaks 2026-07-28 with a `Stateless`
option and negotiates down to earlier revisions, and its `go.mod` requires
`golang.org/x/tools`, `golang.org/x/oauth2`, `github.com/golang-jwt/jwt/v5`,
`github.com/segmentio/encoding` and `github.com/google/jsonschema-go`. Which
of those the linked packages pull in is for that pull request to measure.

- [ ] **Phase A: local bridge** ([#511](../../issues/511))
- [ ] **Phase B: named tunnel, endpoint and OAuth** ([#512](../../issues/512),
  [#513](../../issues/513), [#514](../../issues/514))
- [ ] **Settings** ([#515](../../issues/515))

Done when a claude.ai custom connector at `https://<named-host>/mcp` survives
an app restart and a day of idleness with no new approval, § S9 passes under
`/security-check`, and Claude Code lists a server's players over both
transports.

## Later

Breadth, once the foundations are proven. Ordering here is not fixed, and
most of this is not filed as issues yet — it's too early to scope precisely.
Where an item does have an issue, it is linked.

- **Concurrent multi-server** — run more than one server at a time
  ([#57](../../issues/57)). Everything below `ServerService` assumes a single
  process; the issue scopes only the first step (extracting per-server runtime
  state into a `serverInstance`) and lists the open UI questions.
- **Wings-survey adoption set** — 14 scoped issues
  ([#108](../../issues/108)–[#121](../../issues/121)) from the clean-room
  behavioral survey of Pterodactyl Wings: lifecycle state machine with ready
  detection (implements [#101](../../issues/101)), power-action serialization,
  stop escalation with force kill, console-capture hardening, manager narration,
  free-space preflight, and the close-prompt + re-adopt-on-relaunch feature
  (prerequisite [#99](../../issues/99)). Survey and decisions:
  `survey/wings.md` + `survey/wings-triage.md`; constraints and sequencing for
  implementing sessions: `agent_docs/WINGS_ADOPTION.md`. Per-server shaping is
  a standing constraint shared with #57.

Nothing else here is scoped yet. Add an item only once it has a shape worth
writing down; a bare feature name belongs in a GitHub Issue, not here.

---

## Explicitly out of scope

Recording these so they are not accidentally re-litigated. Every entry points at
where the decision was actually made — this section records, it does not decide.

- **A cloud backend or hosted account system.** Konnekt is local-first: state
  persists as JSON in the Wails app data directory and nothing calls home except
  the update check and the content providers behind the mods tile (Modrinth,
  and CurseForge with the user's own key, today; Hangar under Beta). See `AGENTS.md`'s
  opening line and its "Do not" rule against `localStorage`/`sessionStorage`.
  Remote Access (above) is a tunnel to the user's own machine, not a service.
- **SpigotMC as a content source.** SpigotMC publishes no API. The only route
  is Spiget, a third-party mirror, and it cannot support the mods tile's
  identification path: it indexes no file hashes, so a jar already sitting in
  `plugins/` could only be matched by name. Its download endpoint also
  redirects to an arbitrary off-site URL for resources flagged `external`,
  premium resources cannot be fetched at all, and some of the most-installed
  plugins block automated download outright. Hangar covers the same audience
  with an official API, per-platform dependencies and a SHA-256 index. Revisit
  only if SpigotMC ships a first-party API.
- **Rocky/RHEL 9 packaging.** EL9 never shipped webkit2gtk-4.1 and EL10 dropped
  4.0, so one binary cannot span both. See `agent_docs/DEPENDENCIES.md` and the
  README's Platform support section.
- **A second frontend for mobile.** Remote Access serves the same responsive
  build through a shim; there is no native app and no second bundle. See the
  Remote access section above.

Releases and snapshots carry a macOS DMG (a universal, ad-hoc signed `.app`).
Its self-update support is tracked in `agent_docs/HEALTH_CHECKLIST.md`'s
"Release follow-ups". Code-signing and notarisation used to sit there; they are
Beta work now, above.

---

## Implementation notes for Claude Code

### Adding a tile (checklist)

1. Create `frontend/src/tiles/<TileName>/index.tsx`
2. Create `frontend/src/tiles/<TileName>/types.ts` if the tile has
   its own local state shape
3. Register in `frontend/src/tiles/registry.ts` — extend the array,
   never restructure the file
4. If new Go data is needed:
   a. Add struct to `backend/models/` if it crosses the IPC boundary
   b. Add method to relevant service in `backend/services/`
   c. Bind method on the App struct in `app.go` (repo root)
   d. Run `wails generate module` to regenerate TS bindings
   e. Import from `frontend/wailsjs/go/main/` in the tile
5. Run `pnpm typecheck` and `go vet ./...` before marking done
6. Remote Access (the same tile is served to a browser):
   a. Fetch data only through generated bindings — never raw `window.go`
   b. Emit/consume events through `EventBus`, never `runtime.EventsEmit` directly
   c. Classify every new bound method in `remote_methods.go`: a tier and a
      reason, or `neverRemote`. `remote_methods_test.go` fails until it is.
   d. A control that calls a `neverRemote` method (a file dialog, "open
      folder") is not drawn when `isRemoteBrowser()` (`lib/ipc.ts`), and an
      admin-tier call is never made unprompted: it raises a prompt on the
      desktop

### Event naming convention

Wails runtime events use colon-namespaced strings:

- `log:line` — console log line from server stdout
- `stats:snapshot` — periodic stats update
- `notification:event` — user-facing notification
- `backup:progress` — backup operation progress
- `backup:complete` — backup finished
- `backup:error` — backup failed

Define all event name constants in `frontend/src/lib/constants.ts` and `backend/services/events.go` — never hardcode event strings inline.

### Go service pattern

Each service follows this shape:

```go
type MyService struct {
    ctx context.Context
    // fields
}

func NewMyService() *MyService {
    return &MyService{}
}

func (s *MyService) SetContext(ctx context.Context) {
    s.ctx = ctx
}
```

Services are instantiated in `app.go`, context is set in `startup()`.
