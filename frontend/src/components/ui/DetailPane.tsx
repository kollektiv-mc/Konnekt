import type { ReactNode } from 'react'
import { detailPageClass, usePhoneDetail } from '../../hooks/usePhoneDetail'
import type { PhoneDetail } from '../../hooks/usePhoneDetail'

/**
 * A page's detail column that is not an inspector (the selected schedule, the
 * open file): itself on a wider window, a page over the list on a phone.
 */
export function DetailPane({
  detail,
  className = '',
  children,
}: {
  detail: PhoneDetail
  className?: string
  children: ReactNode
}) {
  const { asPage, open } = usePhoneDetail(detail)
  if (!asPage) return <div className={className}>{children}</div>
  return (
    <div inert={!open} className={`${detailPageClass(open)} ${className}`}>
      {children}
    </div>
  )
}
