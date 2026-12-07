// Marks pack sync, which shipped before it was tried on a real pack. The
// scheduler's modpack blocks say the same when placed (alphaBlocks.ts).
export function AlphaBadge() {
  return (
    <span className="text-warning text-2xs shrink-0 rounded bg-white/[0.06] px-1 font-normal">
      Alpha
    </span>
  )
}
