import type { ReactNode } from 'react'

/**
 * A control with its label above it, as on the Add server and Settings boards.
 * A `label` element, so clicking the text focuses the control and the control
 * needs no accessible name of its own.
 */
export function FormField({
  label,
  className = '',
  children,
}: {
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <span className="text-text-secondary">{label}</span>
      {children}
    </label>
  )
}
