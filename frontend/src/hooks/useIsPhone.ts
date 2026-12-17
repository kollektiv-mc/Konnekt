import { useSyncExternalStore } from 'react'

// Tailwind's `max-sm`, for the one thing CSS cannot do with it: the menu is
// the home screen on a phone, so it has to stop being `inert` there.
const QUERY = '(max-width: 639.98px)'

function subscribe(onChange: () => void) {
  // jsdom has no matchMedia, hence the optional call.
  const mq = window.matchMedia?.(QUERY)
  mq?.addEventListener('change', onChange)
  return () => mq?.removeEventListener('change', onChange)
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(QUERY).matches ?? false)
}
