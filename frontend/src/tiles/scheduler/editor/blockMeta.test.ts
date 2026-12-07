import { describe, it, expect } from 'vitest'
import { categoryLabel } from './blockMeta'

describe('categoryLabel', () => {
  it('names a category in the singular and the plural', () => {
    expect(categoryLabel('action')).toBe('Action')
    expect(categoryLabel('action', true)).toBe('Actions')
    expect(categoryLabel('trigger', true)).toBe('Triggers')
  })

  it('keeps a category with no plural as it is', () => {
    expect(categoryLabel('control', true)).toBe('Control')
    expect(categoryLabel('data', true)).toBe('Data')
  })

  it('capitalises one it does not know', () => {
    expect(categoryLabel('misc')).toBe('Misc')
  })
})
