import type { NotifKind } from '../../stores/useNotificationsStore'

// "errors" matches both 'error' and 'crash' (same severity).
export type KindFilter = 'all' | 'join' | 'info' | 'warn' | 'errors'

export const FILTER_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'join', label: 'Joins' },
  { value: 'info', label: 'Info' },
  { value: 'warn', label: 'Warn' },
  { value: 'errors', label: 'Errors' },
]

export function matchesFilter(kind: NotifKind, filter: KindFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'errors') return kind === 'error' || kind === 'crash'
  return kind === filter
}

export const KIND_LABEL: Record<NotifKind, string> = {
  crash: 'Crash',
  join: 'Join',
  info: 'Info',
  warn: 'Warn',
  error: 'Error',
}

// Only the severity colours the message; the rest reads as plain text.
export const KIND_TEXT: Record<NotifKind, string> = {
  crash: 'text-danger',
  join: 'text-text-primary',
  info: 'text-text-primary',
  warn: 'text-warning',
  error: 'text-danger',
}

// The dot and the time on a face carry the severity too, in the same colours.
export const KIND_TONE: Record<NotifKind, string> = {
  crash: 'text-danger',
  join: 'text-text-muted',
  info: 'text-text-muted',
  warn: 'text-warning',
  error: 'text-danger',
}
