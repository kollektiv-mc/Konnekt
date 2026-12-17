import { Tag } from '../../components/ui/Tag'

// Marks content that does not load on a dedicated server. Modrinth says so per
// version, and Fabric and Quilt jars say so themselves; a server that loads one
// anyway at best ignores it and at worst refuses to start.
export function ClientOnlyBadge() {
  return <Tag tone="warning">Client only</Tag>
}
