# Konnekt: health backlog

Open gaps against `agent_docs/HEALTH_CHECKLIST.md`. An entry is a few lines:
what is wrong, what stands in the way, the issue. When it closes, delete it here
and, if the reasoning would otherwise have to be found again, write it up in
`agent_docs/HEALTH_LOG.md`.

Every number was re-measured on 2026-12-27 unless an entry says otherwise.

## P2

- **CurseForge jars added by hand are not identified.** The identify pass asks
  Modrinth only, so such a jar stays "local" and gets no updates. CurseForge's
  fingerprint endpoint (MurmurHash2 over the jar with whitespace removed) is the
  way in. #249, #250.
- **The CurseForge release key is pending.** Konnekt applied to Overwolf for a
  key on 2026-11-21. `release.yml` already passes the `CURSEFORGE_API_KEY`
  secret into `curseForgeBuiltInKey`, so approval needs only the secret. Never
  commit the value.
- **The warmed chunks are near their budget,** at 777 of 800 KB gzip. The entry
  is not: 157 of 175 KB since the mods library left it.
- **Notification code is split by the chunk graph, not by meaning:**
  `lib/notify.ts`, `lib/appNotify.ts`, `lib/scheduleNotify.ts` and
  `lib/toast.ts`, whose category gate is copied into `GraphEditor.tsx`. Importing
  the settings store or `toast.ts` from a lazy chunk once put the entry over
  budget. Now that it has headroom, fold them into one module and drop the copy.
- **The frontend coverage floor is 50% against a measured 80.6%** of lines. A
  ratchet that far below holds nothing.
- **React Compiler lint rules are off.** `eslint-plugin-react-hooks`'s
  `recommended-latest` gives 45 findings in 36 files, 29 of them
  `set-state-in-effect` and 9 `refs`. The gate was coverage, and it is met: the
  mods tile, the lowest, is at 68% of lines. The few in `worlds/scene/` are the
  usual imperative ref pattern and want suppressions, not fixes.
- **Wings adoption, waves 3 and 4:** #114, #119 and #121, then #118 and #117
  (after #99). Read `agent_docs/WINGS_ADOPTION.md` and the one issue. #57 is a
  constraint on all of them.
- **The changelog's stacked pull request guarantee is untested.** Nothing pins
  `merged_pulls()` in `.github/scripts/release-notes.py`. The file comes from the
  template, so the test is written there. The repository also still allows squash
  merges, which drop a child pull request from the notes. #263.
- **Mutation baselines:** `modservice.go` (#350) and `config_editor.go` (#352)
  each kill 28% of mutants, measured 2026-09-13. The frontend has no baseline
  (#317).

## P3

- **Expensive subtrees and re-renders.** `Dashboard` re-renders its tiles on
  every maximize and during a drag. Memoizing them was measured on 2026-08-29 at
  5 dropped frames against 3 over a scripted drag, and reverted to keep that
  change small. Measure again before acting; whether it matters on a real GPU is
  unknown.
- **`_ =` on a `Close()` with no `//nolint` reason:** seven in `s3client.go` and
  one in `destinations.go`. Annotate them, then widen the `no discarded errors`
  invariant to this form.
- **Dead code.** knip reports 11 unused icon exports in `lib/icons.ts` and two
  unused types (`NamedTunnel`, `ModSearchResult`); `style.css` still carries the
  removed carousel's `backup-sphere-spin` keyframes; `stageDHSnapshot`
  (`dhsnapshot_index.go`) and `mcpBridgeCommand` (`mcp_bridge.go`) are called by
  tests only.
- **Two progress bars use `duration-300`** (`SettingsModal.tsx`,
  `ModsLibrary.tsx`), a near miss of `--duration-panel` that nobody has ruled on,
  and no invariant holds motion literals. The rest of #286 is done.
- **The console's command input overrides the shared field background** with
  `bg-surface!`, where every other field is `FIELD_CLASS`'s `bg-canvas`. Nothing
  says whether that is meant. The rest of #385 is done.
- **No lint rule stops a colour set through `el.style` in an event handler.** None
  is left, so a selector on that assignment inside a JSX handler would hold it.
  The rest of #279 is done.
- **The console loses your place in history across a reflow** when you have
  scrolled up. Restoring it means recording the top visible row on every scroll
  event, on the tile's hottest path. #386.
- **Dependency resolution is serial and silent.** Resolve siblings with a small
  fan-out (Modrinth limits at 300 a minute) and show progress. Do not cap the
  depth: `seen` already ends the walk, and a cap drops required mods. #251
  reshapes the interface, so keep progress out of it. #282.
- **A maximized Overview fetches its sections' data a second time** beside the
  tiles on the canvas. #212.
- **A failed update shows raw error text,** so the UI cannot suggest running as
  Administrator. `options.App.ErrorFormatter` would carry a kind across the
  bridge with no model type; it is global, so it has to fall back to
  `err.Error()`, and `lib/ipc.ts`'s `errMsg` has to learn the shape. #284.
- **Restore leaves the folder with `os.MkdirTemp`'s 0700 mode** and deletes the
  `.bak-<timestamp>` copy at once, so there is no undo. Revisit with #121 or #30.
- **`classifyLine` in `useConsoleStore.ts` colours any line with "Done" or
  "joined the game" green,** looser than the backend's `reServerReady`, so chat
  can trip it. Cosmetic.
- **`untilMs(0)` reads "now"** where `relativeMs(0)` and `fmtDate(0)` read a
  dash. Its one caller guards; move the guard in when a caller stops.
- **Typing in a config file of several megabytes costs about 100 ms a key**
  (measured 2026-10-25, #767): each change turns the document into one string and
  parses it again. Worth fixing when someone edits a file that size by hand.
- **From the 2026-09-08 audit:** the NeoForge installer has no checksum (#310),
  duplicate panels, menus and paths (#313), the functions holding the size
  ratchet (#314), `server_windows.go` outside CodeQL (#321).

## Release follow-ups

- **`wails.json`'s `productVersion` is not stamped on Windows,** so the exe's
  file properties show the `-dev` base. The macOS jobs already stamp it.
- **Three tags predate the version scheme** (`v0.1-alpha`, `v1.1-alpha`,
  `v2.0-alpha`) and sort above every real version. Deleting them needs a yes.
- **macOS has no self-update.** `platformAssetNameFor` has no darwin case, so a
  DMG build is offered an update whose install fails. It wants an in-place swap
  of the `.app` or a "download the new .dmg" path like the RPM's. Remote
  Access's tunnel has no darwin pin either.
- **Rocky and RHEL 9** would need a webkit2gtk-4.0 build and an updater that
  probes the installed version. Out of scope in `ROADMAP.md`.
