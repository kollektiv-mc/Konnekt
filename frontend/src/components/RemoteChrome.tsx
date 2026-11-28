import { useState } from 'react'
import { useRemoteClient } from '../hooks/useRemoteClient'
import { signOut } from '../lib/remoteRuntime'
import { Tooltip } from './ui/Tooltip'

/**
 * The parts of the window that exist only in a browser served by Remote Access.
 * Both import `lib/remoteRuntime`, so this module is loaded with `React.lazy`
 * and only when `isRemoteBrowser()`: a static import from anything the desktop
 * also loads would put the runtime in its entry chunk (`pnpm check-bundle`).
 */

/** Shown while an admin-tier call waits for someone at the desktop to answer it. */
export function RemoteBanner() {
  const { waiting, stepUp } = useRemoteClient()
  if (waiting.length === 0) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-canvas text-warning border-warning/30 text-2xs z-popover border-hairline fixed top-1.5 left-1/2 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 rounded px-3 py-1"
    >
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      <span className="shrink-0">
        {/* The step-up dialog already says the desktop can answer too, and the
            longer line ran under the title bar's controls on a phone. */}
        {stepUp ? 'Waiting for approval' : 'Waiting for approval on the desktop'}
      </span>
      <span className="truncate font-mono">{[...new Set(waiting)].join(', ')}</span>
    </div>
  )
}

/** The title bar's half: who this browser is, and the way out. */
export function RemoteSession() {
  const { device } = useRemoteClient()
  const [leaving, setLeaving] = useState(false)

  return (
    <>
      {device !== '' && (
        <Tooltip text={`Signed in as ${device}`}>
          <span className="text-2xs text-muted mr-1 max-w-40 truncate max-sm:hidden">{device}</span>
        </Tooltip>
      )}
      <button
        type="button"
        disabled={leaving}
        onClick={() => {
          setLeaving(true)
          void signOut()
        }}
        className="titlebar-no-drag border-hairline border-border-subtle text-2xs text-muted hover:bg-hover mr-1 flex h-6 items-center rounded px-2 transition-colors disabled:opacity-50"
      >
        Sign out
      </button>
    </>
  )
}
