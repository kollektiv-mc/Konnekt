import { describe, it, expect } from 'vitest'
import { parseDocument } from 'yaml'
import { applyYamlEdit, parseYamlFields } from './parseYaml'

const ROLES = 'roles:\n  - id: visitor\n    weight: 10\n'

describe('parseYamlFields', () => {
  // #929: a list of maps became a chip list, whose edits wrote each map back as a string.
  it('gives a list of maps a JSON field', () => {
    const field = parseYamlFields(ROLES)[0]
    expect(field.type).toBe('json')
    expect(JSON.parse(String(field.value))).toEqual([{ id: 'visitor', weight: 10 }])
  })

  it('writes the parsed list back as maps', () => {
    const out = applyYamlEdit(ROLES, ['roles'], [{ id: 'builder', weight: 20 }])
    expect(parseDocument(out).toJSON()).toEqual({ roles: [{ id: 'builder', weight: 20 }] })
  })
})
