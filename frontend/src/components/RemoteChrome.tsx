import { useState } from 'react'
import { useRemoteClient } from '../hooks/useRemoteClient'
import { signOut } from '../lib/remoteRuntime'
import { Button } from './ui/Button'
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
      className="bg-overlay shadow-overlay z-popover fixed top-1.5 left-1/2 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-2 px-3 py-2"
    >
      <span aria-hidden className="bg-warning size-1.5 shrink-0" />
      <span className="text-text-primary shrink-0">
        {/* The step-up dialog already says the desktop can answer too, and the
            longer line ran under the title bar's controls on a phone. */}
        {stepUp ? 'Waiting for approval' : 'Waiting for approval on the desktop'}
      </span>
      <span className="text-text-muted truncate">{[...new Set(waiting)].join(', ')}</span>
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
          <span className="text-text-muted max-w-40 truncate text-xs max-sm:hidden">{device}</span>
        </Tooltip>
      )}
      <Button
        variant="quiet"
        size="sm"
        disabled={leaving}
        onClick={() => {
          setLeaving(true)
          void signOut()
        }}
      >
        Sign out
      </Button>
    </>
  )
}
