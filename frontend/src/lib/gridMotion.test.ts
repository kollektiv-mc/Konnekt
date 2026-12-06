import { describe, expect, it } from 'vitest'
import { readTranslation, tileMotion } from './gridMotion'

describe('readTranslation', () => {
  it('reads the translation out of a matrix', () => {
    expect(readTranslation('matrix(1, 0, 0, 1, -120.5, 48)')).toEqual({ x: -120.5, y: 48 })
  })

  it('reads no transform as no translation', () => {
    expect(readTranslation('none')).toEqual({ x: 0, y: 0 })
    expect(readTranslation('')).toEqual({ x: 0, y: 0 })
  })
})

describe('tileMotion', () => {
  const slot = { x: 300, y: 100, w: 200, h: 150 }

  it('plays nothing for a tile that is where it belongs', () => {
    expect(tileMotion(slot, { ...slot, x: 300.2 })).toEqual({ move: null, block: null, face: null })
  })

  it('glides a moved tile from where it was drawn', () => {
    const motion = tileMotion({ ...slot, x: 0, y: 250 }, slot)
    expect(motion.move).toEqual([{ transform: 'translate(-300px, 150px)' }, { transform: 'none' }])
    expect(motion.block).toBeNull()
    expect(motion.face).toBeNull()
  })

  it('grows the block and uncovers the face of a tile that got bigger', () => {
    const motion = tileMotion({ ...slot, w: 120, h: 150 }, slot)
    expect(motion.move).toBeNull()
    expect(motion.block).toEqual([
      { width: '120px', height: '150px' },
      { width: '200px', height: '150px' },
    ])
    expect(motion.face).toEqual([
      { clipPath: 'inset(0 80px 0px 0)' },
      { clipPath: 'inset(0 0 0 0)' },
    ])
  })

  it('closes the block in around a tile that got smaller, with nothing hidden', () => {
    const motion = tileMotion({ ...slot, w: 320, h: 300 }, slot)
    expect(motion.block?.[0]).toEqual({ width: '320px', height: '300px' })
    expect(motion.face).toBeNull()
  })
})
