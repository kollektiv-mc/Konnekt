import type { models } from '../../../../wailsjs/go/models'
import type { ToastInput } from '../../../stores/useNotificationsStore'

// shortcut: modpack sync shipped before it was tried on a real pack, so its
// blocks are listed here by id. Drop an id once its block has been tested on
// one, and this file with the last.
const ALPHA_BLOCKS = new Set(['action.modpackCheck', 'action.modpackSync'])

/** The bubble raised when an alpha block is placed, or null for any other block. */
export function alphaBlockToast(def: models.BlockDef): ToastInput | null {
  if (!ALPHA_BLOCKS.has(def.id)) return null
  return {
    key: `alpha:${def.id}`,
    category: 'warnings',
    tone: 'warn',
    title: `${def.label} is in alpha`,
    text: 'Modpack sync is new and lightly tested. Back up the server before a sync.',
  }
}
