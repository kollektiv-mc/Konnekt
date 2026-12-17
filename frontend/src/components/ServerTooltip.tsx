import { loaderLabel } from '../lib/loaders'
import { Field, Fields } from './ui/Inspector'
import type { ServerSummary } from '../types'

interface Props {
  summary: ServerSummary | null
  /** Viewport coordinates of the hovered tab, from getBoundingClientRect(). */
  anchor: { top: number; left: number }
}

/**
 * Hover card for a server tab. Fixed-positioned under the tab, and z-popover
 * because the top bar stays hoverable while a tile is maximized, so the card
 * has to clear the maximize overlay (lib/layers.ts).
 */
export function ServerTooltip({ summary, anchor }: Props) {
  if (!summary) return null

  return (
    <div
      className="bg-overlay shadow-overlay z-popover pointer-events-none fixed w-72 p-3"
      // eslint-disable-next-line no-restricted-syntax -- anchored to the hovered tab's measured viewport position
      style={{ top: anchor.top, left: anchor.left }}
      role="tooltip"
    >
      <Fields>
        <Field label="Version">{summary.mcVersion || '—'}</Field>
        <Field label="Type">{loaderLabel(summary.loader)}</Field>
        {summary.loaderVersion && <Field label="Build">{summary.loaderVersion}</Field>}
        <Field label="Path">{summary.workingDir || '—'}</Field>
        <Field label="Launch">{summary.launchFile || '—'}</Field>
        <Field label="Status">
          {summary.running ? <span className="text-accent">Running</span> : 'Stopped'}
        </Field>
      </Fields>
    </div>
  )
}
