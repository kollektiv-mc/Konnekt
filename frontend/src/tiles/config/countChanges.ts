/**
 * How many lines of `content` differ from `original`: lines only on one side,
 * counted by multiset so a moved line is no change. A changed value is one
 * removed and one added line, so it counts once. Never 0 for text that differs.
 */
export function countChanges(original: string, content: string): number {
  if (original === content) return 0
  const left = new Map<string, number>()
  for (const line of original.split('\n')) left.set(line, (left.get(line) ?? 0) + 1)
  let added = 0
  for (const line of content.split('\n')) {
    const n = left.get(line) ?? 0
    if (n > 0) left.set(line, n - 1)
    else added++
  }
  let removed = 0
  for (const n of left.values()) removed += n
  return Math.max(added, removed, 1)
}
