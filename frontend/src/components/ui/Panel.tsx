import type { HTMLAttributes, ReactNode } from 'react'

/**
 * A square, borderless block on the ground colour. Pages are made of these
 * with 6px between them (`gap-1.5`); nothing nests a framed card inside one.
 */
export function Panel({
  as: Tag = 'section',
  className = '',
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & {
  as?: 'section' | 'aside' | 'nav' | 'div'
  children: ReactNode
}) {
  return (
    <Tag className={`bg-surface flex min-h-0 min-w-0 flex-col ${className}`} {...rest}>
      {children}
    </Tag>
  )
}

/**
 * The top row of a page panel: the title in the corner, 12px from the left
 * and from the top on every page, then the page's controls. The panel takes
 * no top padding of its own, so the row starts at its edge.
 */
export function PanelBar({
  title,
  className = '',
  children,
}: {
  title: ReactNode
  className?: string
  children?: ReactNode
}) {
  return (
    // On a phone the top bar carries the title, and the controls wrap.
    <div
      className={`phone:h-auto phone:min-h-[42px] phone:flex-wrap phone:py-1.5 flex h-[42px] shrink-0 items-center gap-2 px-3 ${
        children === undefined ? 'phone:hidden' : ''
      } ${className}`}
    >
      <h1 className="phone:hidden m-0 text-sm font-semibold whitespace-nowrap">{title}</h1>
      {children}
    </div>
  )
}

/** The frame a maximized tile's panels sit in: a row with the panel gap. */
export function Page({ className = '', children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`phone:flex-col phone:overflow-y-auto flex h-full min-h-0 gap-1.5 ${className}`}
    >
      {children}
    </div>
  )
}
