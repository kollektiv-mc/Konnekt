export type FieldType =
  'boolean' | 'number' | 'string' | 'text' | 'enum' | 'list' | 'section' | 'motd' | 'json'

export interface ConfigField {
  path: (string | number)[]
  label: string
  description?: string
  type: FieldType
  value: unknown
  options?: string[]
  min?: number
  max?: number
  children?: ConfigField[]
  /** Shown but not editable in the form, for a value its format's edit cannot write back. */
  readOnly?: boolean
}

export function inferType(value: unknown): FieldType {
  if (typeof value === 'boolean') return 'boolean'
  if (typeof value === 'number') return 'number'
  if (Array.isArray(value)) return 'list'
  if (value !== null && typeof value === 'object') return 'section'
  const str = String(value ?? '')
  if (str.length > 120 || str.includes('\n')) return 'text'
  return 'string'
}

/** "serverId" and "server-id" read "Server id"; an acronym such as RCON keeps its capitals. */
export function labelFromKey(key: string): string {
  const words = key
    .replace(/[-_]/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(' ')
    .filter(Boolean)
    .map((w) => (/^[A-Z][a-z]+$/.test(w) ? w.toLowerCase() : w))
  if (words.length === 0) return key
  return (
    words[0].charAt(0).toUpperCase() +
    words[0].slice(1) +
    words
      .slice(1)
      .map((w) => ' ' + w)
      .join('')
  )
}
