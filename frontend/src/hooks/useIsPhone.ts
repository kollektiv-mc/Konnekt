import { useSyncExternalStore } from 'react'

// style.css's `phone:` variant, for the one thing CSS cannot do with it: the menu is
// the home screen on a phone, so it has to stop being `inert` there.
export const PHONE_QUERY = '(max-width: 639.98px), (max-height: 499.98px)'

function subscribe(onChange: () => void) {
  // jsdom has no matchMedia, hence the optional call.
  const mq = window.matchMedia?.(PHONE_QUERY)
  mq?.addEventListener('change', onChange)
  return () => mq?.removeEventListener('change', onChange)
}

export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia?.(PHONE_QUERY).matches ?? false)
}
