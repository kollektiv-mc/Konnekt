import { useReactFlow, useStore } from '@xyflow/react'
import { Icon } from '../../../components/ui/Icon'
import { Fullscreen, Minus, Plus } from '../../../lib/icons'
import { NO_GRAPH_KEYS } from './blockMeta'

const BUTTON =
  'text-text-primary enabled:hover:bg-active-surface flex cursor-pointer items-center bg-transparent px-3 py-1.5 transition-colors disabled:opacity-40'

/**
 * The canvas's zoom strip, bottom right: zoom out, the zoom as a percentage,
 * zoom in, fit view. Drawn here rather than by xyflow's `<Controls>`, whose
 * buttons carry a `title`; Konnekt shows no native WebView tooltips, so the
 * buttons are named by `aria-label` alone. The same limits as the defaults.
 */
export function CanvasControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow()
  const zoom = useStore((s) => s.transform[2])
  const atMax = useStore((s) => s.transform[2] >= s.maxZoom)
  const atMin = useStore((s) => s.transform[2] <= s.minZoom)
  return (
    <div className={`bg-hover absolute right-3 bottom-3 z-10 flex ${NO_GRAPH_KEYS}`}>
      <button
        type="button"
        className={BUTTON}
        onClick={() => void zoomOut()}
        disabled={atMin}
        aria-label="Zoom out"
      >
        <Icon icon={Minus} size="xs" />
      </button>
      <span className="text-text-secondary flex items-center px-1 py-1.5">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        className={BUTTON}
        onClick={() => void zoomIn()}
        disabled={atMax}
        aria-label="Zoom in"
      >
        <Icon icon={Plus} size="xs" />
      </button>
      <button type="button" className={BUTTON} onClick={() => void fitView()} aria-label="Fit view">
        <Icon icon={Fullscreen} size="xs" />
      </button>
    </div>
  )
}
