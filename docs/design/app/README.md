# App redesign

The final design for the next version of the desktop app, direction "E Tonal
blocks": borderless square panels on the `#05060a` ground with 6px gaps
between them, a top bar with one tab per server, Schibsted Grotesk for text,
and JetBrains Mono only for console lines and literal commands. Nothing here is
built yet. `frontend/` is still the shipping app, and these files are the
reference a rollout builds from.

The files are artboards from a Claude Design canvas (`.dc.html`), not finished
screens. Each one loads the canvas runtime through `./support.js`, which is
not in this folder, so opened straight from disk they render without fonts or
interaction. To see them as designed, add the folder's files to a Design
canvas; `canvas.json` is that canvas's layout, and its notes repeat the rules
below beside the boards they apply to.

## Boards

| File | Screen |
| --- | --- |
| [`Main.dc.html`](Main.dc.html) | Dashboard with the default layout |
| [`Scheduler.dc.html`](Scheduler.dc.html) | Scheduler, maximized: schedule list, block chain preview, last run, runs |
| [`Graph-Context.dc.html`](Graph-Context.dc.html) | Graph editor, right-click on a block |
| [`Graph-Add.dc.html`](Graph-Add.dc.html) | Graph editor, Add menu with a category fly-out |
| [`Graph-Edit.dc.html`](Graph-Edit.dc.html) | Graph editor, Edit menu |
| [`Graph-View.dc.html`](Graph-View.dc.html) | Graph editor, View menu |
| [`Graph-Closed.dc.html`](Graph-Closed.dc.html) | Graph editor with the block crate closed |
| [`Backups.dc.html`](Backups.dc.html) | Backups, maximized |
| [`Plugins.dc.html`](Plugins.dc.html) | Mods, maximized (Plugins on Paper and Spigot) |
| [`Console.dc.html`](Console.dc.html) | Console, maximized |
| [`Players.dc.html`](Players.dc.html) | Players, maximized |
| [`Performance.dc.html`](Performance.dc.html) | Performance, maximized, TPS chart drawn hovered |
| [`Commands.dc.html`](Commands.dc.html) | Commands, maximized |
| [`Worlds.dc.html`](Worlds.dc.html) | Worlds, maximized |
| [`Config.dc.html`](Config.dc.html) | Config, maximized, `server.properties` as a form |
| [`Notifications.dc.html`](Notifications.dc.html) | Notifications, maximized, with long messages |
| [`Menu-Drawer.dc.html`](Menu-Drawer.dc.html) | Menu drawer open over the tiles |
| [`Layout-Edit.dc.html`](Layout-Edit.dc.html) | Editing the dashboard layout |
| [`Add-server.dc.html`](Add-server.dc.html) | Adding a server |
| [`Settings.dc.html`](Settings.dc.html) | Settings, Appearance |
| [`Settings-Remote.dc.html`](Settings-Remote.dc.html) | Settings, Remote Access |
| [`Tokens.dc.html`](Tokens.dc.html) | Every token the boards use, with the values Kollektiv gained for them |

[`tile-sizes/`](tile-sizes/) is a second canvas with its own `canvas.json`:

| File | Screen |
| --- | --- |
| [`Main.dc.html`](tile-sizes/Main.dc.html) | The size classes and every tile's face per shape |
| [`Dashboard.dc.html`](tile-sizes/Dashboard.dc.html) | Every tile on one dashboard |
| `Overview` to `Mods` | One board per tile, each face at its pixel size |
| [`Layout-Default.dc.html`](tile-sizes/Layout-Default.dc.html) | Default layout, every tile |
| [`Layout-Essentials.dc.html`](tile-sizes/Layout-Essentials.dc.html) | Essentials layout |
| [`Layout-Console-Focus.dc.html`](tile-sizes/Layout-Console-Focus.dc.html) | Console Focus layout |
| [`Layout-Compact.dc.html`](tile-sizes/Layout-Compact.dc.html) | Compact layout, every tile at Card size |

Board data (players, mods, commands, runs) is sample content.

## Decisions a rollout keeps

**Look**
- Panels are square and borderless; no nested cards, no hairline frames around
  content. Lowercase mono labels, colour on everything and decorative art are
  what the redesign removed.
- No needless titles and no in-app help text.
- Accent fill only for the one main action in a board's top row (Run now, Save,
  Add command). Inspector buttons are neutral. Switches are grey when on.
- Buttons in Console and Commands show their frame only on hover.
- Long values (UUIDs, IPs, graph names, commands) fade out at the end, never
  wrap or show "...". Hovering scrolls them to show the rest, fading the start
  instead; clicking an ID, IP or address copies it.

**Spacing**
- 6px between panels and at the window edge. Tiles, lists and menus pad 12,
  inspectors 16, settings panes 24.
- Every maximized tile's inspector sits on the right, 320px wide.

**Window and navigation**
- Window controls sit at the right end of the top bar after a hairline, 16px
  of space on each side of it. Close hovers in the danger colour.
- The menu is a drawer over the tiles, opened from the button left of
  "Konnekt": Tools, then Layouts at the bottom, Remote access, Settings. A short
  line on a tool's right edge marks a tool that is not on the dashboard; placed
  tools carry nothing. Hovering a layout offers Edit.
- Adding a server selects the "+" tab and hides Stop and Restart. Settings are
  app-wide, so no server tab is selected while they are open.

**Tiles**
- The tile is named Mods or Plugins by the server's loader: NeoForge, Fabric
  and Forge show Mods; Paper and Spigot show Plugins.
- Scheduler: the block chain preview first, then the info, never the chain
  twice. Last-run figures come from each schedule's blocks.
- Graph editor: menus in the order Edit, Add, View, each opening flush under
  its button; the graph-name panel is as wide as the block crate. Blocks show
  the real ports from `frontend/src/tiles/scheduler/editor/blockMeta.ts`:
  trigger in, onComplete and onFailed out, data ports coloured by type.
- Performance: axis values, times and readouts only on the hovered chart; each
  chart carries one assessment word (Steady, Normal, "15 slots free").
- Backups: growth bars keep fixed slots; empty ones are dotted outlines.
- Notifications: a hover rectangle per row, server and kind chips at the
  row's right end.
- Commands: the command starts in one column after the name, left-aligned.
- Unsaved edits read "N unsaved change(s)". A command from Kommands that
  changed reads "Updated".

**Colour**
- Names and values `text-primary`; labels, times, sizes, "N more" and
  assessment words `text-muted`; chart legends and chips `text-secondary`;
  console timestamps `text-faint`. `accent` only for Running, Active and the
  TPS line; `warning` and `danger` only for warnings and failures.
- Chart lines: TPS in `accent`, every other line `text-muted`.

**Tile sizes**

A tile picks its face from its own size in pixels, on two axes. Widths are
Narrow (2 columns), Regular (3 to 5) and Wide (6 and more); heights are Short
(2 rows), Regular (3 to 6) and Tall (7 and more), on the 12 by 12 grid. That
gives five shapes: Strip (short, any width), Column (narrow), Card, Tall and
Wide. The smallest tile is 2 by 2. Height adds rows; width adds detail to each
row.
- A list fills its tile. When more items exist than fit, its last row reads
  "N more"; no gap is left under it.
- Columns in a multi-column face start and end on the same lines.
- A new tile goes into free space first; on a full dashboard it splits the
  tile it is dropped on.

**Still open**
- The Players "In game" block needs data from RCON.

## Tokens

Every colour, size and gap on the boards is a Kollektiv token, listed on the
Tokens board. Schibsted Grotesk, JetBrains Mono, `active-surface`,
`text-base` (13), `text-2xl` (28) and `space-8` (32) come from
kollektiv-mc/Kollektiv#72; this repo picks them up through
`sync-tokens.sh` and `pnpm gen:tokens`, never by editing its generated tokens.
Both fonts are OFL, so the app may bundle them. A light danger surface is
`danger` at 10% alpha, composed from its separable components. The overlay
shadow (0 16px 48px, black 55%) and the scrim (`bg-base` at 50%) stay literal:
the token schema has no shadow type. Block category and port colours, skin
and accent swatches, and player and mod icons are data, not tokens.
