import type { ConfigField } from './inferType'

/** Every leaf field's value by its path, as text, to compare two versions of a file. */
export function snapshot(fields: ConfigField[], into = new Map<string, string>()) {
  for (const f of fields) {
    if (f.type === 'section') snapshot(f.children ?? [], into)
    else into.set(JSON.stringify(f.path), JSON.stringify(f.value))
  }
  return into
}

/** Rows a field takes, to split the top level into two columns of about the same height. */
function weight(f: ConfigField): number {
  if (f.type === 'section') return 1 + (f.children ?? []).reduce((n, c) => n + weight(c), 0)
  return f.type === 'motd' ? 3 : 1
}

/** The first fields go left until the left column holds half of the rows. */
export function splitColumns(fields: ConfigField[]): [ConfigField[], ConfigField[]] {
  const half = fields.reduce((n, f) => n + weight(f), 0) / 2
  const left: ConfigField[] = []
  let rows = 0
  let i = 0
  while (i < fields.length && rows < half) {
    rows += weight(fields[i])
    left.push(fields[i++])
  }
  return [left, fields.slice(i)]
}
