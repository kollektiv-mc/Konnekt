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
 * out with nothing scaled or moved, so no edge is drawn half way through.
 */
export function PageLayer({ shown, layer, className = '', children }: PageLayerProps) {
  return (
    <div
      inert={!shown}
      className={`bg-canvas duration-fast absolute inset-0 px-1.5 pb-1.5 transition-opacity ease-out max-sm:px-0 max-sm:pb-0 ${layer} ${
        shown ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  )
}
