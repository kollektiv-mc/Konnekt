import { describe, it, expect } from 'vitest'
import type { models } from '../../../../wailsjs/go/models'
import { alphaBlockToast } from './alphaBlocks'

const def = (id: string, label: string) => ({ id, label }) as models.BlockDef

describe('alphaBlockToast', () => {
  it('warns for both modpack blocks', () => {
    expect(alphaBlockToast(def('action.modpackCheck', 'Check Modpack'))).toMatchObject({
      tone: 'warn',
      title: 'Check Modpack is in alpha',
    })
    expect(alphaBlockToast(def('action.modpackSync', 'Sync Modpack'))?.key).toBe(
      'alpha:action.modpackSync',
    )
  })

  it('stays quiet for any other block', () => {
    expect(alphaBlockToast(def('action.command', 'Command'))).toBeNull()
  })
})
