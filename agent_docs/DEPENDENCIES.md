# Konnekt — Dependency Policy & Inventory

Referenced by `AGENTS.md` ("Do not add new Go dependencies without
checking `agent_docs/DEPENDENCIES.md`") and
`agent_docs/HEALTH_CHECKLIST.md`'s Scalable pillar. Keep this current when
dependencies are added, removed, or repurposed — it's a decision record, not a
lockfile mirror.

## System build dependencies (not a Go/npm dependency, but tracked here)

Linux builds (dev and the release CI's `build-linux`/`package-rpm` jobs) need
system packages Go modules don't cover, since Wails links against the host's
webkit2gtk: `libgtk-3-dev`/`gtk3-devel` and `libwebkit2gtk-4.1-dev`/
`webkit2gtk4.1-devel` (`webkit2gtk4.1` + `gtk3` at runtime — see
`build/linux/konnekt.spec`'s `Requires:`). No Rocky/RHEL 9 equivalent exists;
see `AGENTS.md`'s "Linux builds" section for why.

## Policy

**Before adding a Go dependency:**
- Prefer the standard library. This app runs local-first on the user's
  machine — every dependency is something that has to be vetted, updated, and
  trusted with local file/process access.
- Justify anything beyond the existing surface (process/OS stats, the Wails
  runtime itself, Windows syscalls). If stdlib or an existing dependency
  already covers it, don't add a new one.
- Record the addition here with a one-line rationale in the same PR.

**Before adding an npm dependency:**
- Prefer what's already in the tree (e.g. reuse Zustand for state, Tailwind
  utilities for styling — see `.claude/rules/frontend-style.md`) over a new
  library that does the same job differently.
- Heavy/rarely-used dependencies must be lazy-loaded (`React.lazy` +
  `Suspense`), per the existing `worlds` (three.js), `performance` (recharts),
  `scheduler` (`@xyflow`), `config` (CodeMirror) and `mods` (react-markdown)
  pattern — see the Scalable pillar in `HEALTH_CHECKLIST.md`. Splitting it out
  is half the job: add the same import specifier to `frontend/src/lib/prefetch.ts`
  so it is warmed during idle time, or the cost simply moves to the first time
  the tile is opened.
- Check the production bundle budget (`pnpm check-bundle`, 175 KB gzip for
  the entry chunk and the chunks it imports statically) isn't blown by the
  addition.
- Record the addition here with a one-line rationale in the same PR.

**Periodically** (see `HEALTH_CHECKLIST.md`'s Scalable pillar): confirm
dependencies are still current and that nothing here is unused or duplicated
with another library doing the same job.

## Current inventory

### Go (`go.mod`, direct requires)

| Module | Rationale |
|---|---|
| `github.com/minio/selfupdate` | In-place self-update: replaces the running executable with a checksum-verified download (`backend/services/update.go`), handling the Windows "can't overwrite a running exe" rename dance and automatic rollback on a failed write. Maintained fork of the long-standard `inconshreveable/go-update`; reimplementing that platform-specific swap/rollback logic by hand wasn't worth it. |
| `github.com/shirou/gopsutil/v4` | Cross-platform CPU/RAM stats polling (`backend/services/stats.go`) |
| `github.com/wailsapp/wails/v2` | App shell — Go↔WebView bridge, IPC binding generation |
| `golang.org/x/sys` | Windows syscalls for Job Object child-process cleanup (`backend/services/server_windows.go`) |
| `github.com/gorilla/websocket` | The Remote Access event mirror (`backend/services/remote_ws.go`, #43): the EventBus over `GET /ws`. Already in the tree as Wails' own transitive dependency at the same version, so promoting it to a direct require adds no code to vet, and it is the one WebSocket library the Go ecosystem has kept maintained at that footprint. `golang.org/x/net/websocket` is also already present and was not used: its own package doc points elsewhere, and it lacks ping/pong control and per-message deadlines. Its `Upgrader.CheckOrigin` is handed the same Host allowlist the request guard uses, never its default |
| `golang.org/x/crypto` | `argon2` only: the Remote Access password hash (`backend/services/remote_auth.go`, #45). `agent_docs/SECURITY_CHECKLIST.md` § S8.4 pins argon2id, which the standard library does not have. Already in the tree as Wails' own transitive dependency at the same version, so promoting it to a direct require adds no code to vet. The comparison is `crypto/subtle` and every token is `crypto/rand`, both standard library |
| `github.com/sigstore/sigstore-go` | Update authenticity (`backend/services/update_provenance.go`, #432, `SECURITY_CHECKLIST.md` § S1.2): before the updater downloads a binary, it verifies the build provenance `release.yml`/`snapshot.yml` publish with `actions/attest` against Sigstore's public-good trust root, read through TUF from the root.json this module embeds. The verification is Fulcio certificate chains, SCTs, Rekor inclusion and a DSSE signature, which is not code to hand-write. The cost is real and was measured: a stripped build of a program linking `backend/services` went from 6.8 MB to 18.7 MB (+11.9 MB), because the `verify` and `bundle` packages pull in Rekor's generated clients, gRPC, protobuf, go-openapi and OpenTelemetry, and `go.mod` gained about 60 indirect requires. Signing `checksums.txt` with an ed25519 key outside the repository was the stdlib-only alternative; it was not chosen because it adds a secret to keep and rotate, where the attestation is already published and needs none |
| `github.com/modelcontextprotocol/go-sdk` | The MCP server behind the Claude tools (`backend/services/mcp.go`, #509, `SECURITY_CHECKLIST.md` § S9): JSON-RPC framing, `tools/list` and `tools/call`, the stdio and Streamable HTTP transports, and the protocol negotiation. It is the specification project's own SDK. A hand-written layer was the stdlib-only alternative and was not chosen because the protocol moved twice in a year: 2026-07-28 removed the `initialize` handshake and sessions, added `server/discover`, per-request `_meta` versioning and required `Mcp-Method` headers, and v1.8.0 speaks that revision with a `Stateless` option while negotiating down to the earlier ones; tracking that by hand is a larger and riskier surface than the module. Measured before adding (2026-10-17): a program using its server and both transports links `github.com/google/jsonschema-go`, `github.com/segmentio/encoding` with its `asm` package, `github.com/yosida95/uritemplate/v3`, `golang.org/x/oauth2` and `golang.org/x/time` beyond what was already in the tree; `golang.org/x/tools` and `github.com/golang-jwt/jwt/v5` are in its `go.mod` but not linked, and a stripped build of a program linking `backend/services` went from 18.8 MB to 20.4 MB (+1.5 MB). The decision was taken in the project thread on 2026-10-17 |
| `github.com/google/jsonschema-go` | The MCP SDK's schema type, imported directly because the catalog builds each tool's input schema by hand (`mcp.go`'s `mcpToolDef`) rather than inferring one from a struct: the inputs are data in `mcp_tools.go`, not Go types. Already in the tree as the SDK's own dependency at the same version, so promoting it adds no code to vet |
| `github.com/BurntSushi/toml` | Reading packwiz packs for modpack sync (`backend/services/packwiz.go`, #456): `pack.toml`, `index.toml` and each `.pw.toml` metafile. Unlike the one `mods.toml` field `modjar.go` scans for by hand, a pack is the input a sync trusts with which jars to install, so it is decoded by a full TOML parser rather than a line scanner that would misread arrays of tables, escapes and multi-line strings. MIT, no dependencies of its own (its `go.mod` requires nothing), and the standard library has no TOML |

All other Go modules in `go.mod` are transitive (`// indirect`), pulled in by
the direct dependencies above (mostly Wails' own runtime/webview/toast
stack and gopsutil's per-OS backends).

**Considered and not added:** a filesystem-watch library (`fsnotify`). The
Kommands link reader (`backend/services/kommands.go`) has to notice when
`os.UserConfigDir()/kommands/saved-commands.json` changes, which is the textbook
case for one. It does an `os.Stat` mtime-and-size comparison instead: one small
file, checked on startup, on window focus and on a 30s timer, and the responsive
path is the focus refresh rather than the timer. A watch would buy latency
nobody can perceive here in exchange for a dependency with per-platform
backends. Revisit if a second or third shared file appears (#213 Phase 1's
marker file, #218's run-request file) and the poll starts to look like a loop
rather than a check.

Revisited once, for the mod folder scan (`backend/services/modidentify.go`,
#52): a jar dropped into `mods/` or `plugins/` from a file manager announces
itself to nobody, so `ModService` compares a name/size/mtime fingerprint of
those two directories on the same 30s cadence. Still not fsnotify, and for a
sharper reason than the Kommands case. A watch reports *that* something
changed, which is the cheap half; the expensive half is hashing the new jar and
asking Modrinth what it is, and that has to be gated on a comparison against
known state either way. An unchanged folder costs one `os.ReadDir` per server
and stops there. Two pollers is the count at which this entry starts to look
thin — a third means read it again.

**Considered and not added:** a log-rotation library (`lumberjack` and
friends). `backend/services/logging.go` writes through stdlib `log/slog` on Go
1.24 and does its own single-file rotation in ten lines, because one desktop
client writing occasional lines does not need size-tiered archives. Revisit
only if the log ever grows a real retention requirement.

### Frontend (`frontend/package.json`, direct dependencies)

| Package | Rationale |
|---|---|
| `react`, `react-dom` | UI framework |
| `zustand` | Per-domain state stores (`CLAUDE.md`'s "one Zustand store per domain" rule) |
| `lucide-react` | The app's icon set (`lib/icons.ts` re-exports it; `components/ui/Icon.tsx` is the only render path). ISC, `sideEffects: false`, so the entry chunk pays only for the icons re-exported: measured 2.6 KB gzip for the 20 re-exported when this landed, against 1600+ available; 31 today, and `pnpm dlx knip` from `frontend/` is what says whether every one of them is still rendered (#311 found three that were not). Chosen over hand-vendoring the SVGs because the shipped path data is the same data lucide.dev serves, verified icon-by-icon when this landed, so there is nothing to transcribe and nothing to drift |
| `react-grid-layout` | Tile drag/resize grid system — used via its v2 modern API (`GridLayout`, `useContainerWidth`, `verticalCompactor` — its default, best-tested mode), not the `/legacy` v1-compat wrapper and not `noCompactor` free placement (tried and abandoned — see `agent_docs/HEALTH_LOG.md`'s "crate-drag placement, rebuilt" for the upstream-confirmed bugs that ruled it out) |
| `recharts` | Performance-tile charts, lazy-loaded (`tiles/performance/charts.tsx`) |
| `three`, `@react-three/fiber`, `@react-three/drei` | Worlds tile's 3D planetary scene, lazy-loaded (`tiles/worlds/scene/`) |
| `@xyflow/react` | Node-graph editor for the scheduler tile's block system (`tiles/scheduler/editor/`), lazy-loaded behind the maximized editor (`tiles/scheduler/index.tsx`) |
| `@codemirror/lang-json`, `@codemirror/lang-yaml`, `@codemirror/state`, `@codemirror/view`, `@uiw/react-codemirror` | server.properties / config file editor, lazy-loaded behind the maximized editor (`tiles/config/EditorPanel.tsx`) |
| `react-markdown`, `remark-gfm`, `rehype-raw` | Rendering mod descriptions / changelogs in the mods tile, lazy-loaded (`tiles/mods/MarkdownBody.tsx`). `rehype-raw` is what pulls in parse5 and the full HTML parser, which is most of the weight |
| `rehype-sanitize` | The allowlist `rehype-raw`'s output is run through before it renders (`tiles/mods/MarkdownBody.tsx`, #306). A mod body is the one path by which remote HTML reaches a WebView that is same-origin with the Wails bridge, and `rehype-raw` passes `<iframe srcdoc>`, `<object>` and `<meta http-equiv>` through untouched. Same maintainers and the same hast tree as `rehype-raw`, so it is a schema over nodes already in memory rather than a second parser; `hast-util-sanitize` underneath is its only dependency. In the same lazy chunk, so the entry budget is unaffected |
| `smol-toml`, `yaml` | Parsing server config formats in the config tile; reached only through the lazy `EditorPanel` chunk |
| `qrcode-generator` | The QR code of the authenticator enrolment (`components/settings/AuthenticatorSection.tsx`, #529, #530): the otpauth URI drawn as SVG so a phone can scan it. MIT, no dependencies, about 11 KB gzip, pinned to the exact version. Reached only from the lazy Settings pane chunk, so the entry budget is unaffected |
| `@fontsource-variable/schibsted-grotesk`, `@fontsource-variable/jetbrains-mono` | The suite's `--font-sans` and `--font-mono` (kollektiv `design/tokens.json`, chosen 2026-12-05), bundled by `frontend/src/style.css`. OFL, so unlike the ITF families they may ship from a public repository (#442). One variable latin file per family, loaded as assets rather than in the entry chunk; pinned to the exact version |

Dev-only tooling (build, lint, format, test — Vite, TypeScript, ESLint,
Prettier, Vitest, Tailwind, etc.) isn't itemized here; it's inspectable
directly from `devDependencies` in `frontend/package.json` and doesn't ship in
the production bundle.

One dev-only package is worth a line anyway, because of where it is *not*
allowed to reach. `@types/node` exists so `tsconfig.node.json` can typecheck
`vite.config.ts` (#371), and it is scoped to that project by its `types`
list. `tsconfig.app.json` sets `"types": []` for the same reason from the other
side: without it TypeScript auto-includes every `@types/*` package, and
`process`, `Buffer` and the `node:` builtins would typecheck inside browser code
that has none of them at runtime, which is exactly the class of bug
`vite.config.ts`'s `DRAGGABLE_DEBUG` comment records.

One devDependency earns a line anyway, because it pulls a browser: `playwright`
drives `demo/record.mjs`, which films the website's feature clips from the
built demo in CI. It lives in `frontend/package.json` because that is the only
`package.json` in the repo with tooling in it, and `demo/` resolves it from
there. Pinned exactly, since each Playwright version ships its own Chromium
build and the clips should come out the same everywhere. Not `puppeteer`: the
scenes are written as gestures against the real UI, and Playwright's locators
by role and name, its stepped pointer moves and its per-context device scale
are what make those gestures survive a restyle.

A second one earns a line because a gate rests on it: `@vitest/coverage-v8`
is what `pnpm test:coverage` measures with, and the floor in `vite.config.ts`
is compared against its numbers (#287). The v8 provider rather than
`@vitest/coverage-istanbul` because it instruments nothing at build time, so
`pnpm test` stays as fast as it was and the coverage run costs only the
report; it is also Vitest's own default. Its version has to match `vitest`'s
exactly, so it carries the same caret range as `vitest` and the lockfile pins
them to one version; bump the two together.

`vite` belongs to the same set, because `vitest` takes vite as a dependency of
its own and each vitest major accepts only a window of vite majors. A vite
major that outruns vitest leaves the lockfile holding two vites, one for the
app and one for vitest, and `vite.config.ts` stops typechecking because vitest's
`test:` types attach to the copy the config does not use (#486, vite 8 beside
vitest 3). So all three move as one: vite 8.3, vitest 5.0 and
@vitest/coverage-v8 5.0 since #423, and `.github/dependabot.yml`'s `vite-vitest`
group is what files their majors as one pull request. Vitest 5 over 4 because
the 4.x line stopped releasing when 5.0 shipped; it needs Node 22.12 or later.

**Considered and not added:** a QR library (`qrcode`, `qrcode-generator`,
`uqr` and the like). Settings > Remote Access draws the tunnel's address as a
code (#479) so a phone can read it off the screen, which is the case for one.
`frontend/src/lib/qr.ts` is a small in-repo encoder instead: byte mode, level
M, versions 1 to 10 (213 bytes), pure and DOM-free, rendered by
`components/ui/QrCode.tsx` as one inline SVG path. The whole input space is
`https://<words>.trycloudflare.com`, so one mode and one level cover it, and
the libraries are mostly the rest of the standard (numeric, alphanumeric and
kanji modes, ECI, the other levels, versions to 40) and their own canvas, PNG
or DOM renderers, none of which this draws. The address is the one thing the
pane must not send anywhere, and an encoder that fits on a screen is easier to
vouch for than a dependency tree. The risk in writing one is a code that looks
right and does not scan, so it is held to a decoder rather than to review:
`qr.test.ts` pins the tables against the published ones and carries three
symbols (versions 1, 4 and 7) that jsQR and zxing-cpp both read back, and
those two were also run over every version's capacity boundary and all eight
masks, outside the repo, so neither is a dependency. Revisit if something
other than a short URL needs a code, or if the encoder ever has to grow a
second mode.

## Binaries fetched at run time

Not a module and not in any lockfile, so nothing here is seen by Dependabot or
`govulncheck`. Each is pinned in the source and a bump is a pull request.

| Binary | Pinned in | What it is for |
|---|---|---|
| `cloudflared` | `backend/services/tunnel.go` (`tunnelVersion`, `tunnelPins`) | The Remote Access tunnel (#46). Fetched from the release's own GitHub URL the first time the tunnel is switched on, cached under `<data dir>/bin/`, and checked against the pinned byte size and SHA-256 before every execution (`agent_docs/SECURITY_CHECKLIST.md` § S8.10). To move to a new release: take the version and each platform asset's size and SHA-256 from the release, where GitHub's own asset digest and the checksum in the release notes agree, change the three constants per platform, and run `go test ./backend/services -run Tunnel`. Run with `--no-autoupdate`, so it never replaces itself with something unpinned. macOS is not pinned: Cloudflare ships it as a `.tgz` and Konnekt is not built for it. |

## Files vendored into the website

Committed as files rather than installed, so nothing here is seen by
Dependabot either. A bump is a pull request that replaces the file.

| File | From | What it is for |
|---|---|---|
| `website/assets/fonts/Geist-Variable.woff2`, `GeistMono-Variable.woff2` | npm `geist` 1.8.2, `dist/fonts/` | The site's `--font-site` and `--font-site-mono` families (kollektiv `design/tokens.json`). SIL Open Font Licence, beside them as `OFL.txt`, which allows serving them from a public repository where the ITF families do not (#442). Variable files, one per family, since the site uses three weights of each. |

## Removed

- `@react-three/postprocessing` and `postprocessing` — added with the worlds
  scene and listed above as part of it, but no commit ever imported either
  under `frontend/src/` (`git log -S` finds none). Removed with #311; the
  scene renders without a post-processing pass. Re-add when one is written.
- `uplot` — was listed as a direct dependency but never imported under
  `frontend/src/`; the performance tile's charts use `recharts` exclusively.
  Removed (see `HEALTH_CHECKLIST.md`'s "P2 — Repo hygiene").
- `skinview3d` — was reserved for the not-yet-built Beta "player skin
  preview" tile and never imported under `frontend/src/`. Removed because it
  pinned its own `@types/three@0.156.0` + `three@0.156.1`, a second copy
  alongside the app's `@types/three@0.184.1` + `three@0.184.0` — React Three
  Fiber's `Camera` type could resolve against either copy depending on the
  installer's `node_modules` layout, causing an install-dependent
  `unproject()` type error in `tiles/worlds/scene/Galaxy.tsx` (see
  `HEALTH_CHECKLIST.md`'s "P1 — CI blind spot" entry). Re-add, pinned to the
  `0.184.x` line, when the skin-preview tile is actually built.
