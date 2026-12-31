---
paths:
  - "**/*.{html,svg}"
  - "**/*.{jsx,tsx,vue,svelte,astro}"
  - "**/*.md"
---

# Copy a user reads

The words on websites, in apps and in docs for users. Docs for developers
(READMEs, agent docs, code docs, pull requests) may explain how and why.

- Say what the thing is or what the user can do, once: "Export: Save the report
  as a PDF". Leave out how it works, numbers and limits, where it shows up and
  what anyone expects anyway. Give a reason only when asked or when the reader
  would otherwise get it wrong.
- A heading says what is there and stands alone: "Scheduler", not "Automate
  everything". No period, no eyebrow above it (`03 TRANSIT`), no subtitle, and
  a number only where readers follow or cite sections by it. A control that
  explains itself gets no text either.
- Header facts are few, the same for every page of a kind, and labelled with a
  plain noun: "Duration ~20 min".
- A scanned label (tab, menu entry, chip) has at most 20 characters, a message
  beside controls at most 140. Neither wraps. The full text goes in the
  description or a tooltip.
- Never invent proof: user numbers, results, ratings, quotes, customers. Use
  what the owner provides and name its source in the pull request. Without a
  source, leave it off the page, placeholder included, and list it there. A
  demo may use sample data nobody could take for real.
