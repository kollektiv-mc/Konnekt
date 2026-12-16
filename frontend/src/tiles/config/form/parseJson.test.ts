import { describe, it, expect } from 'vitest'
import { applyJsonEdit, parseJsonFields } from './parseJson'

const ROLES = JSON.stringify(
  { default: 'visitor', roles: [{ id: 'visitor', weight: 10 }] },
  null,
  2,
)

describe('parseJsonFields', () => {
  it('gives an array of objects a JSON field', () => {
    const roles = parseJsonFields(ROLES).find((f) => f.path[0] === 'roles')
    expect(roles?.type).toBe('json')
    expect(JSON.parse(String(roles?.value))).toEqual([{ id: 'visitor', weight: 10 }])
  })
})

describe('applyJsonEdit', () => {
  // #929: the roles list was written back as one string.
  it('writes a parsed array back as an array', () => {
    const out = applyJsonEdit(ROLES, ['roles'], [{ id: 'builder', weight: 20 }])
    expect(JSON.parse(out).roles).toEqual([{ id: 'builder', weight: 20 }])
  })
})
