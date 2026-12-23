import { Button } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { FadeText } from '../../components/ui/FadeText'
import { ModIcon } from './ModIcon'

export interface AttentionItem {
  fileName: string
  name: string
  iconUrl: string
  note: string
  /** What the one button does; none when there is nothing to do about it. */
  action?: { label: string; run: () => void }
}

interface Props {
  items: AttentionItem[]
  busy: boolean
  /** The count the restart button offers to apply; 0 hides it. */
  restartCount: number
  restarting: boolean
  restartError: string | null
  onRestart: () => void
  onSelect: (fileName: string) => void
}

/** The mods that want something done, and the restart that applies what is pending. */
export function AttentionPanel({
  items,
  busy,
  restartCount,
  restarting,
  restartError,
  onRestart,
  onSelect,
}: Props) {
  return (
    // As tall as its rows, up to half the column: past that the rows scroll
    // and the inspector under it keeps the other half.
    <Panel className="phone:max-h-none phone:p-3 max-h-1/2 shrink-0 gap-3 p-4">
      <h2 className="phone:hidden m-0 flex shrink-0 justify-between text-sm font-semibold">
        Needs attention
        <span className="text-text-muted font-normal">{items.length}</span>
      </h2>
      {/* Out to the panel's edge, so the scrollbar takes nothing from the rows. */}
      <div className="phone:-mr-3 phone:pr-3 -mr-4 flex min-h-0 flex-col gap-3 overflow-y-auto pr-4">
        {items.map((it) => (
          <div
            key={it.fileName}
            className="bg-elevated relative flex shrink-0 items-center gap-3 p-3"
          >
            <button
              type="button"
              onClick={() => onSelect(it.fileName)}
              className="row-button flex min-w-0 flex-1 cursor-pointer items-center gap-3 bg-transparent p-0 text-left"
            >
              <ModIcon url={it.iconUrl} size={32} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-semibold">
                  <FadeText>{it.name}</FadeText>
                </span>
                <span className="text-warning">
                  <FadeText>{it.note}</FadeText>
                </span>
              </span>
            </button>
            {it.action && (
              <Button
                size="sm"
                className="bg-active-surface! relative"
                onClick={it.action.run}
                disabled={busy}
                aria-label={`${it.action.label} ${it.name}`}
              >
                {it.action.label}
              </Button>
            )}
          </div>
        ))}
      </div>
      {restartError && (
        <p role="alert" className="text-danger m-0 shrink-0">
          {restartError}
        </p>
      )}
      {restartCount > 0 && (
        <Button size="lg" className="shrink-0" onClick={onRestart} disabled={restarting}>
          {restarting
            ? 'Restarting…'
            : `Restart to apply ${restartCount} ${restartCount === 1 ? 'change' : 'changes'}`}
        </Button>
      )}
    </Panel>
  )
}
