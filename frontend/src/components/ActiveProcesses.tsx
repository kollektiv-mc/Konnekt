import { useInstallStore } from '../stores/useInstallStore'
import { useLoaderStore } from '../stores/useLoaderStore'
import { useProcessesStore } from '../stores/useProcessesStore'
import type { ProcessView } from '../stores/useProcessesStore'
import { useUiStore } from '../stores/useUiStore'
import { X } from '../lib/icons'
import { switchServer } from '../lib/switchServer'
import { Icon } from './ui/Icon'

function openView(view: ProcessView) {
  switch (view.kind) {
    case 'loader':
      useLoaderStore.getState().showDialog()
      return
    case 'install':
      useInstallStore.getState().show()
      return
    case 'tile':
      // Held by unsaved work in the open tile, which then asks about it.
      if (view.serverId && switchServer(view.serverId)) return
      useUiStore.getState().requestMaximize(view.tileId, null)
      return
  }
}

/**
 * Live work, in the top bar: a backup, a download, an install. It is status,
 * not a page, so it stays in view whatever the window is showing. A row with
 * somewhere to go opens it; a failed one stays until dismissed.
 */
export function ActiveProcesses() {
  const processes = useProcessesStore((s) => s.processes)
  const dismiss = useProcessesStore((s) => s.dismiss)
  const list = Object.values(processes)
  if (list.length === 0) return null

  return (
    <div className="mr-2 flex min-w-0 items-center gap-4 max-md:hidden">
      {list.map((p) => {
        const failed = p.status === 'failed'
        const state = failed
          ? 'Failed'
          : p.status !== 'running'
            ? 'Done'
            : p.indeterminate
              ? ''
              : `${p.percent}%`
        const text = (
          <>
            <span className="fade-end max-w-56 overflow-hidden whitespace-nowrap">{p.label}</span>
            {state && <span className={failed ? 'text-danger' : 'text-text-muted'}>{state}</span>}
          </>
        )
        return (
          <div key={p.id} className="text-text-secondary flex min-w-0 items-center gap-2">
            {p.view ? (
              <button
                type="button"
                onClick={() => openView(p.view!)}
                className="hover:text-text-primary duration-fast flex min-w-0 cursor-pointer items-center gap-2 bg-transparent transition-colors"
              >
                {text}
              </button>
            ) : (
              text
            )}
            {failed && (
              <button
                type="button"
                onClick={() => dismiss(p.id)}
                aria-label="Dismiss"
                className="text-text-muted hover:text-text-primary duration-fast cursor-pointer bg-transparent transition-colors"
              >
                <Icon icon={X} size="xs" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
