---
paths:
  - "frontend/src/tiles/**"
  - "frontend/src/lib/grid.ts"
  - "frontend/src/lib/tileShape.ts"
  - "frontend/src/components/Dashboard.tsx"
---

# Tile system

Adding a new tile:
1. Create `frontend/src/tiles/MyTile/index.tsx` and `types.ts`
2. Register it in `frontend/src/tiles/registry.ts` with `id`, `label`, `icon`,
   optionally `maximizable`, and `component`. Extend this file, never
   restructure it. The registry's order is the order of the menu's Tools list.
3. No changes to the layout system are required.

The design is `docs/design/app/` (each tool's page) and
`docs/design/app/tile-sizes/` (each tool's dashboard faces); its README holds
the rules both follow.

A tile component draws two things. On the dashboard it draws its face, one per
shape: `TileWrapper/useTileShape.ts`'s `useTileShape()` returns `strip`,
`column`, `card`, `tall` or `wide` from the tile's own size in pixels
(`lib/tileShape.ts`), so a smaller window steps faces down by itself and no
face is tied to a grid span. With `maximized` set it draws its page, which
fills the window under the top bar. There is one face per shape and no
per-tile layout setting.

A face is built from the shared parts: `TileMeta` puts the one line at the
right of the header ("5 of 20"), `components/ui/Figure.tsx` sets a key figure,
and `components/ui/FillList.tsx` fills the tile with rows and turns the last
one into "N more" when the list is longer than the tile. A face never scrolls.
A page is built from `components/ui/Panel.tsx` and `components/ui/Inspector.tsx`;
the inspector is 320px wide and always on the right.

A new tile is per-server by construction: `Dashboard.tsx` keys the tile tree
`${tile.id}:${serverId}` (#234), so a switch remounts every tile and its
hooks refetch for the new id. What that does not cover is state held outside
the tile: a Zustand store keeps its data across the remount, so a store that
holds server data resets on switch (`useServerStore.reset`,
`useSchedulerStore.hydratedFor`), and an `EventsOn` listener for a
server-scoped event filters on the payload's `serverID`, the way
`tiles/players/usePlayers.ts` does. `lib/serverScoping.test.ts` fails on a
listener that does not, and `.claude/rules/ipc.md` has the rest.

A new tile does **not** appear in the Overview tile, and that is deliberate.
Overview (`tiles/overview/`) is a designed dashboard of six chosen sections —
status, CPU/RAM/players, roster, active world, recent backups, armed schedules
— not a roll-up of whatever the registry happens to hold. A registry-driven
roll-up was built first (#211's own approach) and read as a second copy of the
canvas: it said what each tile says, in each tile's words, and answered "how is
this server doing" no faster than the canvas already did. Adding a section is a
deliberate edit to `OverviewPanel.tsx`, not a field on a registry entry.

Overview's own tile id is `stats`, deliberately: it is persisted verbatim in
three JSON files under the app data dir, so renaming it would orphan every
saved layout. Do not "tidy" it to `overview`.

Overview is also the **one sanctioned exception** to "tiles are self-contained,
no cross-tile dependencies" (`AGENTS.md`). It imports five other
tiles' hooks and presentational components: backups, performance, players,
scheduler and worlds. Three rules keep that from rotting:
it only ever reads, never writes through another tile's actions; it never
imports a tile's *lazy* half, which is why `WorldSection` uses `useWorlds` and
nothing under `worlds/scene/`; and every section is wrapped in its own
`ErrorBoundary`, so one tile's domain failing cannot take the panel.

Overview's compact face is the server's vitals and reads only `useServerStore`;
every section of the dashboard mounts only when the tile is maximized. That
split is load-bearing rather than cosmetic. Each section fetches on mount, so
hanging them off `maximized` is what stops a burst of Go calls (and the recharts
chunk) firing merely because Overview sits on the canvas — which, on a fresh
install, it does.

The dashboard is a fixed grid of twelve columns by twelve rows that always
fills the window, so it never scrolls (`lib/grid.ts`, pure functions;
`components/Dashboard.tsx` turns pointers into calls). Tiles rest where they
are put and nothing compacts. The smallest tile is two by two. Moving a tile
onto another trades their places, resizing trims the neighbour like a
splitter, and a tool dropped from the menu takes open space first and
otherwise halves the tile it is dropped on. Tiles move and resize only while
the layout is being edited; otherwise a click on the header opens the page.

While it is arranged the dashboard moves. `hooks/useGridMotion.ts` glides
every tile whose slot changed, whatever changed it, and the tile being moved is
carried under the pointer over the slot it would land in. A tile panel is two
layers for that: its block, which is the colour and the frame, and its face. A
size change sizes the block and uncovers the face, so a face is laid out once,
at its new size, and never stretched. Other tiles give way only where the
pointer rests, so carrying a tile across the dashboard does not move every tile
it passes.

A stored layout is `{"grid":12,"items":[{i,x,y,w,h}]}` and is the only record
of which tiles are placed. A layout saved by the earlier six-column grid is
converted on read (`fromLegacy`) or replaced by the built-in of the same name,
after a copy under "Name (old)" if the user had changed it.
One that cannot be converted shows as Default and is never written over.
