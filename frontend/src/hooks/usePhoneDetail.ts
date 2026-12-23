import { useEffect, useRef } from 'react'
import { useIsPhone } from './useIsPhone'
import { useUiStore } from '../stores/useUiStore'

/**
 * On a phone the detail of a list is a page of its own: a row opens it over
 * the list and the top bar's Back closes it. `label` is the bar's title. A
 * page whose list falls back to another row when the chosen one goes passes
 * `open` only for the chosen one: its buttons must not change target unseen.
 */
export interface PhoneDetail {
  open: boolean
  label: string
  onBack: () => void
}

/** The page classes of an open or closed detail on a phone: it slides in from the right. */
export function detailPageClass(open: boolean): string {
  return `bg-canvas duration-panel ease-standard absolute inset-0 z-20 overflow-y-auto transition-[translate,visibility] ${
    open ? 'visible translate-x-0' : 'invisible translate-x-full'
  }`
}

/**
 * Whether `detail` is drawn as a page, and whether that page is open. While it
 * is, the top bar's title is its label and Back calls `onBack`.
 */
export function usePhoneDetail(detail: PhoneDetail | undefined) {
  const isPhone = useIsPhone()
  const asPage = isPhone && detail !== undefined
  const open = asPage && detail.open
  const label = detail?.label ?? ''
  // Read at the moment of the tap, so a caller may pass a new function each render.
  const onBack = useRef(detail?.onBack)
  onBack.current = detail?.onBack

  useEffect(() => {
    if (!open) return
    useUiStore.getState().setInnerPage({ label, close: () => onBack.current?.() })
    return () => useUiStore.getState().setInnerPage(null)
  }, [open, label])

  return { asPage, open }
}
