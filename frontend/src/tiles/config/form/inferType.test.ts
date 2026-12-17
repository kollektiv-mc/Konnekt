import { describe, it, expect } from 'vitest'
import { labelFromKey } from './inferType'

describe('labelFromKey', () => {
  it('reads sentence case from dashes, underscores and camel case', () => {
    expect(labelFromKey('server-port')).toBe('Server port')
    expect(labelFromKey('serverId')).toBe('Server id')
    expect(labelFromKey('max_tick_time')).toBe('Max tick time')
  })

  it('keeps an acronym in capitals', () => {
    expect(labelFromKey('enableRCON')).toBe('Enable RCON')
  })
})
