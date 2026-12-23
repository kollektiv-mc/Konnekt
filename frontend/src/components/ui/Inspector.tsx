import type { ReactNode } from 'react'
import { detailPageClass, usePhoneDetail } from '../../hooks/usePhoneDetail'
import type { PhoneDetail } from '../../hooks/usePhoneDetail'
import { FadeText } from './FadeText'
import { Panel } from './Panel'

export type { PhoneDetail }

/**
 * The right-hand panel of a maximized tile: 320px wide, 16px padding, on
 * every tile alike. Its buttons are neutral and sit at the bottom. On a phone
 * it sits under the page's other panels, or with `detail` it is a page a row
 * of the list opens.
 */
export function Inspector({
  className = '',
  detail,
  children,
}: {
  className?: string
  detail?: PhoneDetail
  children: ReactNode
}) {
  const { asPage, open } = usePhoneDetail(detail)
  if (asPage) {
    return (
      <Panel
        as="aside"
        inert={!open}
        className={`${detailPageClass(open)} bg-surface-solid! gap-4 p-4 ${className}`}
      >
        {children}
      </Panel>
    )
  }
  return (
    <Panel
      as="aside"
      className={`w-80 shrink-0 gap-4 overflow-y-auto p-4 max-md:w-64 max-sm:w-full max-sm:overflow-visible ${className}`}
    >
      {children}
    </Panel>
  )
}

export function InspectorTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h2 className="m-0 text-xl font-semibold">
        <FadeText>{children}</FadeText>
      </h2>
      {sub !== undefined && <span className="text-text-muted">{sub}</span>}
    </div>
  )
}

/** A group heading inside an inspector or a page: "Access", "In game". */
export function GroupHeading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <h3 className="text-text-secondary m-0 mt-1 flex justify-between text-base font-semibold">
      {children}
      {aside !== undefined && <span className="text-text-muted font-normal">{aside}</span>}
    </h3>
  )
}

/** Label and value pairs. The label column is 96px, as on every inspector board. */
export function Fields({ children }: { children: ReactNode }) {
  return <dl className="m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2">{children}</dl>
}

interface FieldProps {
  label: string
  children: ReactNode
  /** Clicking the value copies it: for an ID, an IP or an address. */
  copy?: string
}

export function Field({ label, children, copy }: FieldProps) {
  return (
    <>
      <dt className="text-text-muted">{label}</dt>
      <dd className="m-0 min-w-0">
        <FadeText copy={copy} copyLabel={`Copy ${label}`}>
          {children}
        </FadeText>
      </dd>
    </>
  )
}

/** The inspector's buttons, pinned to its bottom edge. */
export function InspectorActions({ children }: { children: ReactNode }) {
  return <div className="mt-auto flex shrink-0 flex-col gap-1.5 pt-2">{children}</div>
}
