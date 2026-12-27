# Konnekt: health checklist

What the codebase has to satisfy, under four pillars: **Clean, Stable, Scalable
/ Future-proof, Performant**. It is the target, not a snapshot: when the code
falls short, untick the item and record the gap in `HEALTH_BACKLOG.md` or an
issue, never reword the item to match the code.

After a change, read the pillars it touches. Before a milestone, or roughly
monthly, go through all four.

Everything a machine can check is declared in `.claude/suite.json` and run by
`python3 .claude/suite-check.py` or `/suite-kit:health`. Items marked **(gate)**
are held there, by a test or by lint, and need no reading by hand. In a clean
tree run `pnpm build` first: `main.go` embeds `frontend/dist`, and `go vet` and
`go test` need it.

| File                           | Read it when                                          |
| ------------------------------ | ----------------------------------------------------- |
| `agent_docs/HEALTH_VERIFY.md`  | you check an item: its command, known false positives |
| `agent_docs/HEALTH_BACKLOG.md` | you look for open gaps or are about to record one     |
| `agent_docs/HEALTH_LOG.md`     | you need to know how a closed gap was fixed           |

An item here is at most four lines: the rule and, where it prevents a wrong fix,
the reason. Commands go to `HEALTH_VERIFY.md` under the item's bold name, and a
number a command prints is not copied into either file.

---

## 1. Clean

- [x] **Go static checks.** `go vet` and `gofmt -l .` report nothing. **(gate)**
- [ ] **Discarded errors.** No blank `_` error ignore in Go without a trailing
      `//nolint:errcheck // reason`. The `x, _ :=` form is a gate; the `_ =`
      form is not.
- [x] **Lint and formatting.** ESLint and Prettier pass over the whole of
      `frontend/`, Prettier over `website/`. **(gate)**
- [x] **No `any`.** Use `unknown` and narrow. The one exception is
      `worlds/scene/Sun.tsx`: `three` and `@react-three/fiber` disagree about a
      type, which `Galaxy.tsx` casts around for the same reason.
- [x] **Generated bindings.** Nothing under `frontend/wailsjs/` is hand-edited,
      and a `backend/models/` or `App` change ships with its regeneration.
- [x] **No struct inside a map value** in a bound method's types. Wails emits a
      dangling reference that degrades to `any`. **(gate)**
- [x] **IPC shapes are aliased** from `wailsjs/go/models`, never redeclared.
      `AppSettings` and `ConfigFile` stay hand-written on purpose: they narrow Go
      strings to literal unions.
- [x] **No inline `style={{}}`** except for computed values, each with a
      documented `eslint-disable-next-line`. **(gate)**
- [x] **Overlay layers.** An app-wide overlay uses a named layer from
      `lib/layers.ts`, never a number. A tile's own sibling order stays numeric.
- [ ] **Motion tokens.** A duration or easing reuses a `--duration-*` or
      `--ease-*` token unless the motion is genuinely one of a kind and says so
      where it sits. A new value is added in kollektiv, never here.
- [x] **No build artifacts** or untriaged scratch documents are committed.
- [x] **Docs match the tree.** What `AGENTS.md` and `agent_docs/ROADMAP.md` say
      is still true, the roadmap's non-feature sections included.
- [ ] **No dead code.** No unused export, orphaned file or unreachable branch.
      A sweep to run before a milestone, not a gate.
- [x] **Size ratchet.** `.aislop/config.yml`'s function and file limits are
      lowered as #314 shrinks their holders, never raised.
- [ ] **Security lint is triaged.** Every accepted gosec finding carries
      `#nosec <rule> -- <reason>` where it sits. The full yardstick is
      `agent_docs/SECURITY_CHECKLIST.md`, run by `/security-check`.
- [x] **Lint suppressions give a reason.** Every `aislop-ignore` names its rule
      and carries a reason or an issue number. Never run `aislop fix`.

## 2. Stable

- [x] **Critical paths are tested:** RCON, Modrinth, backup and restore, path
      traversal guards, scheduler engine, store logic, critical hooks. Both
      coverage floors are ratchets: raised as coverage rises, never lowered.
      **(gate)** Mutation runs before a milestone check what coverage cannot see.
- [x] **CI is green** on every push and pull request, on Windows and Linux.
- [x] **Remote content never reaches the bridge unfiltered.** Third-party HTML
      goes through `MarkdownBody`'s `rehype-sanitize` and the Content Security
      Policy in `index.html`. A new sink uses the same two layers.
- [x] **Bound methods return an error,** wrapped with context
      (`fmt.Errorf("...: %w", err)`).
- [x] **Per-server scoping** holds on both sides of the bridge, per
      `.claude/rules/ipc.md`. **(gate)**
- [x] **Listeners are cleaned up.** Every `EventsOn` registers synchronously in
      an effect whose cleanup releases it.
- [x] **No data polling.** Data arrives on a Wails event. The two `setInterval`s
      left are the console batcher and an approval's countdown clock.
- [x] **Process lifecycle:** the Windows Job Object cleanup, the RCON timeouts
      and the mod providers' timeout and 429 handling are intact.
- [x] **Failures leave a trace on disk.** Go diagnostics use `log/slog`; render
      errors, escaped exceptions and unhandled rejections reach `konnekt.log`
      through `lib/clientErrors.ts`. No log-rotation dependency
      (`DEPENDENCIES.md`).
- [x] **Store writes record and rethrow,** and their callers handle it. Two
      exceptions, or they get "fixed" back: no Wails bridge at all keeps the
      optimistic value, and `useLayoutStore`'s `persistActive` does not rethrow.
- [x] **`ErrorBoundary` and offline states.** The app and every tile sit in a
      boundary. A tile that renders "nothing here" tells apart a stopped server
      (`running`), a silent backend (`reachable`) and no bridge. **(gate)**

## 3. Scalable / Future-proof

- [x] **Heavy dependencies are lazy** and in `lib/prefetch.ts`'s warm list with
      the same specifier: three.js, recharts, `@xyflow`, CodeMirror,
      react-markdown. "Already in the bundle" is no reason to skip the split: V8
      compiles a function on its first call. **(gate for the warm list)**
- [x] **Bundle budgets.** The entry and the warmed chunks stay inside
      `check-bundle-size.mjs`'s two budgets, lowered after a split. **(gate)**
- [x] **`tiles/registry.ts` is extended, not restructured,** for a new tile.
- [x] **One domain per store.** No store imports another's state.
- [x] **Go structs are the source of truth** for TypeScript types (see the two
      IPC items under Clean).
- [x] **Dependencies are current,** maintained, and not two for one job.
- [x] **Go dependencies are recorded** in `agent_docs/DEPENDENCIES.md` with a
      rationale before they are added, and removed there when dropped.
- [x] **Local-first.** No `localStorage` or `sessionStorage`; Go writes to the
      app data directory.

## 4. Performant

- [x] **Console lines are batched** (150 ms, `hooks/useConsoleSync.ts`).
- [x] **Buffers are capped:** performance history, the console store, the
      backend's stats history and console ring.
- [x] **Poll cadences are deliberate.** Every `time.NewTicker` matches the list
      in `HEALTH_VERIFY.md`; a new one is a decision, not a copied default.
- [ ] **Expensive subtrees do not re-render** on an unrelated parent update: the
      worlds scene and the charts first. Needs a profiler run in the app.
- [x] **Chunks warm unnoticed:** one per idle slot, never while the user is
      interacting, and only after the splash has unmounted.

---

## Open backlog

In `agent_docs/HEALTH_BACKLOG.md`.
