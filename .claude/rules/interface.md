---
paths:
  - "**/*.{html,css,scss,svg}"
  - "**/*.{jsx,tsx,vue,svelte,astro}"
---

# Interface

What a user sees and operates. The design comes from the user and their
references. These rules keep it working and free of generated-page habits.

- An interface looks right and works in every browser, on every screen, with
  every input and at every moment: phone and desktop, touch and keyboard, used
  slowly or fast, the first time and again, while it loads, is empty or fails.
- Motion is continuous: anything that moves, grows or fades passes through every
  value in between, and the parts of one thing move as one. Check it slowed
  down, frame by frame. A jump is there only when the design asks for one.
- A control (dialog, menu, select, combobox, tooltip) comes from the platform
  or the one headless library named in `agent_docs/DEPENDENCIES.md`. Never
  hand-write its focus, keyboard or ARIA handling.
- Spacing shows what belongs together: tighter inside a group than between
  groups, a heading closest to its own content. Things with a border or
  background are already grouped and may sit closer. Equal things get equal
  gaps, from the project's scale.
- Structure and emphasis come from position, spacing, size, weight and muted
  colour. No separator glyph between facts (`·`, `|`, `/`): make them two
  elements. No arrow or code glyph on a label, no single headline word set
  apart by colour or italic.
- Decoration carries information or goes. A pill marks a status or a filter, a
  box or divider separates what spacing cannot. No gradient, dither or ASCII
  art as filler, no ladder of tints of one hue.
- Only running text has a width limit. Any other line wraps when its column is
  full, a heading between phrases. One or two words left alone on a line mean a
  shorter sentence.
