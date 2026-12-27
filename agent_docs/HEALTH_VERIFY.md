# Konnekt: verifying the health checklist

How to check the items in `agent_docs/HEALTH_CHECKLIST.md` that need a command
or a warning, under the same bold names. Read the entry for the item you are
checking, not the file. An item with no entry here is a **(gate)** or is checked
by reading. Paths under `src/` are run from `frontend/`, the rest from the root.

## Clean

**Discarded errors.** Both must print nothing:

```bash
grep -rn "_ = " --include=*.go app.go backend/ | grep -v nolint | grep -v _test.go
grep -rnE ", _ (:?=)" --include=*.go app.go backend/ | grep -v nolint | grep -v _test.go | grep -vE '\.\(|resolveTarget\('
```

The second is `suite.json`'s `no discarded errors` invariant, and is there
because the first cannot see an error in the second return position: forty of
them went unnoticed that way. A comma-ok type assertion (`v, _ := x.(T)`) is
idiomatic and not an error.

**Lint and formatting.** The pre-commit hook's glob is `*.{ts,tsx,css}`, so JSON
and `.mjs` are caught only by `pnpm format:check` and `pnpm format:website`.
`website/.prettierrc.json` is the frontend's without the Tailwind plugin.

**Generated bindings.** `wails generate module`, then
`git diff --exit-code frontend/wailsjs`. Use the CLI version `go.mod` pins,
since another generator's diff is not a hand edit. A cloud container can run it:
`go install github.com/wailsapp/wails/v2/cmd/wails@<go.mod version>`. A clean
diff does not prove a struct was emitted at all; the map-value and aliasing
items cover that.

**IPC shapes are aliased.** `grep -n "^export interface" src/types/index.ts`.
Every entry either has no Go counterpart (`TileProps`, `TileDefinition`) or says
why it cannot alias. A field added in Go is silently missing from a copy.

**No inline `style={{}}`.** `pnpm exec eslint src`: 0 errors.

**Overlay layers.** Both must print nothing. The first matches inside a quoted
class string only, so a comment naming an old number is left alone; `z-[1]` to
`z-[9]`, `z-10` and `z-20` are a tile's own scale.

```bash
grep -rnE "['\"\`][^'\"\`]*\bz-(\[[0-9]{2,}\]|[3-9]0|100)\b" src --include='*.tsx' --include='*.ts' | grep -v '\.test\.'
grep -rnE "z-index:\s*[0-9]{2,}" src
```

**Motion tokens.** A motion literal has five spellings. Every match must be a
documented one-off, and the list is a floor: also follow a constant to its value
(`hooks/useGridMotion.ts`'s `TIMING`).

```bash
grep -rnE "(duration|delay)-\[[0-9.]+m?s\]|ease-\[" src   # arbitrary values
grep -rnE "\b(duration|delay)-[0-9]+\b" src               # Tailwind's own scale
grep -rnE "\[transition:[^]]*\]" src                      # arbitrary shorthand
grep -rnE "transition:|animation:" src                    # inline and hand CSS
grep -rnE "\.style\.(transition|animation)\s*=" src       # direct DOM assignment
```

There is no `suite.json` invariant for this: the decorative sites keep their
literals, so one would need an exclude list first. `pnpm check-tokens` holds the
other half, that a token-named class compiles to a rule.

**Docs match the tree.** Read `AGENTS.md`'s "Project structure" and "Build & dev
commands" against the tree and `frontend/package.json`. Both are partial on
purpose, so the test is whether what they say is true. Then read ROADMAP.md's
"Later", "Explicitly out of scope" and "Implementation notes", which nobody
re-reads while shipping a feature; a block of Kommands' roadmap once sat there.

**No dead code.** Sweep the whole tree; a grep per name only finds what you
already suspect.

```bash
go run golang.org/x/tools/cmd/deadcode@latest ./...            # GOOS=linux and GOOS=windows
go run honnef.co/go/tools/cmd/staticcheck@latest -checks=U1000 ./...   # the same two
pnpm dlx knip                                                  # from frontend/
```

Either GOOS alone gives false positives, because of the per-OS files. To target
the other one, build the tool first and set `GOOS` only for the analysis.
`frontend/knip.json` holds the known false positives, so a clean tree prints
nothing. The aislop gate vendors knip but does not report these for this layout.

**Security lint is triaged.** The scanner commands and their pins are in
`SECURITY_CHECKLIST.md` § Scanners. `grep -rn "#nosec" --include=*.go .`: every
hit names a rule and a reason. Which findings are expected, and why, is in the
same section. `govulncheck` runs in CI's `backend` and `backend-linux` jobs, since
a cloud environment may refuse `vuln.go.dev`.

**Lint suppressions give a reason.**
`grep -rn "aislop-ignore" --include=*.go --include=*.ts --include=*.tsx --include=*.js . | grep -v node_modules | grep -v -- "--"`
prints nothing.

## Stable

**Critical paths are tested.** `go run ./scripts/coverage-floor` and
`pnpm test:coverage` print the measurement and hold the floor. Mutation testing
is `go-mutesting` (jonbaldie v2), one file per invocation: a mutant's side
effects on the working directory persist, and a leftover `eula.txt` once made
two files score 100%. Look at what is left in `backend/services/` before
believing a number (HEALTH_LOG, 2026-09-13). The frontend has no baseline (#317).

**Remote content never reaches the bridge unfiltered.**
`pnpm vitest run src/tiles/mods/MarkdownBody` feeds the hostile shapes, and
`grep -rn "dangerouslySetInnerHTML\|innerHTML" src` matches tests only. The
policy is stripped in dev, so a resource it refuses shows up in `wails build`
and not in `wails dev`.

**Bound methods return an error.** Must print nothing (`startup` and
`beforeClose` are lifecycle hooks, not bound methods):

```bash
grep -nE "^func \(a \*App\) [A-Z]" app.go | grep -vE "error\)? *\{"
```

**Listeners are cleaned up.**
`grep -rn "EventsOn(" src --include=*.ts --include=*.tsx | grep -v "\.test\."`.
Five spellings of the cleanup are in use and all are fine: one `cleanup` handle,
one `off` or `cancel`, numbered `c1` to `c6`, named `offX`, and an array drained
in the cleanup. An `await` before the handle is captured is the leak.

**No data polling.**
`grep -rn "setInterval(" src --include=*.ts --include=*.tsx | grep -v test`
matches `hooks/useConsoleSync.ts` and `components/RemotePrompts.tsx`.

**Process lifecycle.** Each must still match:

```bash
grep -n "JobObject" backend/services/server_windows.go
grep -n "Timeout" backend/services/rcon.go backend/services/modrinth.go backend/services/curseforge.go
grep -nE "Retry-After|429" backend/services/provider_http.go
```

**Failures leave a trace on disk.**
`grep -rn "fmt.Print\|println(" app.go main.go backend/ --include=*.go | grep -v _test`
matches writes to a server's stdin and `main.go`'s `konnekt mcp` error, which
runs in a terminal. Nothing else may. The frontend half is
`lib/clientErrors.test.ts` and `go test . -run LogClientError`.

**Store writes record and rethrow.** `grep -rn "best-effort\|console.error"
src/stores` prints nothing; then read each `catch` in a write action, and its
callers: a rethrow into a caller that ignores it is the same bug one level up.
The two exceptions are explained in `.claude/rules/ipc.md` and in the comment
above `persistActive`.

**`ErrorBoundary` and offline states.** The tests are the check:
`tiles/noBridge.test.tsx` mounts every tile against the real bindings with no
`window.go`, `tiles/TileWrapper/index.test.tsx` throws inside a tile, and
`tiles/console/index.test.tsx` and `tiles/players/emptyStates.test.tsx` show the
pattern for a new tile's offline states. `noBridge` mocks nothing on purpose: an
automock resolves instead of throwing, and every case would pass vacuously.
With no bridge a generated binding throws before a promise exists, so a trailing
`.catch()` never runs: reads go through `lib/ipc.ts`'s `readOr()`, writes branch
on `hasWailsBridge()`, and a bare `EventsOn` sits in a try/catch.

## Scalable / Future-proof

**Heavy dependencies are lazy.** `pnpm build`, then find each library in a chunk
of its own. `pnpm check-prefetch` holds the pairing with the warm list, because
a specifier that drifts by one directory hop resolves to a second copy of the
module and warms nothing, with no other symptom.

**`tiles/registry.ts` is extended.**
`git diff origin/main -- frontend/src/tiles/registry.ts` adds entries and leaves
`TileDefinition` (`id`, `label`, `icon`, `maximizable`, `component`) alone.

**One domain per store.** `grep -rn "stores/" src/stores | grep -v test` prints
nothing.

**Dependencies are current.** `go list -m -u all`, `pnpm outdated`, and
`pnpm why <pkg>` for a suspected duplicate. A second `zustand` 4 beside the
app's 5, from `@xyflow/react` and `tunnel-rat`, is benign: private stores that
nothing shares. A second `three` is not, because its types cross packages.
Dependabot ignores `wails/v2` so that each upgrade is done on purpose.

**Local-first.** `grep -rn "localStorage\|sessionStorage" src` matches comments
only.

## Performant

**Buffers are capped.** Each append slices or shifts: `usePerformanceHistory.ts`,
`useConsoleStore.ts`, `backend/services/stats.go` and
`backend/services/server.go`.

**Poll cadences are deliberate.**
`grep -rnE "time\.(NewTicker|Tick)\(" backend/services` matches these:

| Where                                      | Interval                          |
| ------------------------------------------ | --------------------------------- |
| `server.go`, TPS over RCON                 | 15 s, with the server flavour cached |
| `stats.go`, process stats                  | 10 s                              |
| `scheduler_triggers.go`, the cron tick     | 1 min, pushes `schedule:next-runs` |
| `kommands.go`, the shared file             | 30 s                              |
| `modidentify.go`, the mods folder          | 30 s                              |
| `remote.go`, the Remote Access idle stop   | a quarter of the idle timeout     |
| `remote_ws.go`, the WebSocket ping         | nine tenths of the pong timeout   |

**Expensive subtrees do not re-render.** React DevTools Profiler over a drag of
the tile grid. A list of subtrees without `React.memo` is not evidence; the
render count is.
