import type { ReactNode } from 'react'

interface PageLayerProps {
  shown: boolean
  /** The layer class: `z-overlay` for an open tile, `z-modal` for an app page. */
  layer: 'z-overlay' | 'z-modal'
  className?: string
  children: ReactNode
}

/**
 * A page under the top bar, edge to edge over the dashboard. It fades in and
 * out with nothing scaled or moved, so no edge is drawn half way through. On a
 * phone it slides in over the home screen from the right and back out, as a
 * detail page does, so Back shows where it goes.
 */
export function PageLayer({ shown, layer, className = '', children }: PageLayerProps) {
  return (
    <div
      inert={!shown}
      className={`bg-canvas duration-fast phone:duration-panel phone:ease-standard phone:px-0 phone:pb-0 phone:transition-[translate] absolute inset-0 px-1.5 pb-1.5 transition-opacity ease-out ${layer} ${
        shown ? 'opacity-100' : 'phone:translate-x-full phone:opacity-100 opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  )
}
