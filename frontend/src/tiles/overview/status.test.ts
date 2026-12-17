import { describe, it, expect } from 'vitest'
import { fmtUptime, serverPhase } from './status'
import type { ServerStatus } from '../../types'

const BASE: ServerStatus = {
  running: false,
  state: 'offline',
  uptime: '0s',
  players: 0,
  maxPlayers: 20,
  tps: 0,
  ramUsed: 0,
  ramTotal: 2048,
}

describe('fmtUptime', () => {
  it.each([
    ['3h 12m 0s', '3 h 12 min'],
    ['12m 5s', '12 min'],
    ['42s', '42 s'],
  ])('reads %s as %s', (raw, text) => {
    expect(fmtUptime(raw)).toBe(text)
  })
})

describe('serverPhase', () => {
  it('lets unreachable win over any phase', () => {
    const phase = serverPhase(false, { ...BASE, running: true, state: 'starting' })
    expect(phase.word).toBe('Unreachable')
    expect(phase.online).toBe(false)
  })

  it('names the uptime while the server runs', () => {
    const phase = serverPhase(true, {
      ...BASE,
      running: true,
      state: 'running',
      uptime: '1h 2m 3s',
    })
    expect(phase.line).toBe('Running, 1 h 2 min')
    expect(phase.online).toBe(true)
  })

  it('reads starting as live but not running', () => {
    const phase = serverPhase(true, { ...BASE, running: true, state: 'starting' })
    expect(phase.word).toBe('Starting')
    expect(phase.online).toBe(true)
  })

  it('reads a stopped server as offline', () => {
    expect(serverPhase(true, BASE).word).toBe('Offline')
  })
})
