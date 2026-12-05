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

/** The frame a maximized tile's panels sit in: a row with the panel gap. */
export function Page({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`flex h-full min-h-0 gap-1.5 ${className}`}>{children}</div>
}
