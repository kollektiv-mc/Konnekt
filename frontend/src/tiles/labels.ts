import { usesPlugins } from '../lib/loaders'
import { TILE_REGISTRY } from './registry'

/**
 * A tile's name as the user reads it. One tile is named by the server it is
 * shown for: Mods on NeoForge, Fabric and Forge, Plugins on Paper and Spigot.
 */
export function tileLabel(id: string, loader: string | undefined): string {
  if (id === 'mods') return usesPlugins(loader) ? 'Plugins' : 'Mods'
  return TILE_REGISTRY.find((t) => t.id === id)?.label ?? id
}
