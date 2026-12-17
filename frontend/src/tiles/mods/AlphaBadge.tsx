import { Tag } from '../../components/ui/Tag'

// Marks pack sync, which shipped before it was tried on a real pack. The
// scheduler's modpack blocks say the same when placed (alphaBlocks.ts).
export function AlphaBadge() {
  return <Tag tone="warning">Alpha</Tag>
}
