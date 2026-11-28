import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useRemoteClient } from '../hooks/useRemoteClient'
import { cancelStepUp, submitStepUp } from '../lib/remoteRuntime'

const CARD =
  'bg-canvas border-border-subtle border-hairline flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-4 rounded-xl p-5'
const INPUT =
  'bg-surface border-border-subtle text-text-primary focus:border-border-hover border-hairline w-full min-w-0 rounded px-2 py-1.5 font-mono text-base transition-colors outline-none'
const BUTTON =
  'border-border-subtle text-text-muted hover:bg-hover border-hairline rounded px-3 py-1.5 text-xs transition-colors disabled:opacity-40'
const PRIMARY =
  'text-accent border-accent/30 hover:bg-accent/10 border-hairline rounded px-3 py-1.5 text-xs transition-colors disabled:opacity-40'

/** `SaveServerConfig` as "Save server config". */
function humanizeMethod(method: string): string {
  const words = method.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Lets a remote browser approve its own waiting admin-tier call with the Remote
 * Access password and an authenticator code, instead of waiting for someone at
 * the desktop. Mounted in the remote-only tree and loaded with `React.lazy`.
 * Nothing typed here outlives the dialog.
 */
export function StepUpDialog() {
  const { stepUp } = useRemoteClient()
  if (!stepUp) return null
  // Keyed on the method: a second call starts from empty fields.
  return <Form key={stepUp.method} method={stepUp.method} />
}

function Form({ method }: { method: string }) {
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // The server ended the step-up (off, locked out, signed out): the call keeps
  // waiting on the desktop, and the message stays until it is closed.
  const [ended, setEnded] = useState(false)
  const [closed, setClosed] = useState(false)
  const [approved, setApproved] = useState(false)
  const passwordRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    passwordRef.current?.focus()
  }, [])

  useEffect(() => {
    if (closed) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (ended) setClosed(true)
      else cancelStepUp()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closed, ended])

  if (closed) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || approved) return
    setBusy(true)
    setError('')
    const result = await submitStepUp(password, code)
    setBusy(false)
    setCode('')
    if (result.status === 'approved') {
      setPassword('')
      setApproved(true)
      return
    }
    setError(result.message)
    if (result.status === 'closed') {
      setPassword('')
      setEnded(true)
    }
  }

  return (
    <div className="z-dialog fixed inset-0 flex items-center justify-center bg-[rgba(0,0,0,0.6)]">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="step-up-title"
        onSubmit={(e) => void submit(e)}
        className={CARD}
      >
        <span id="step-up-title" className="text-text-primary text-sm font-medium">
          {humanizeMethod(method)}
        </span>
        {!ended && (
          <>
            <label className="text-text-muted flex flex-col gap-1 text-xs">
              Password
              <input
                ref={passwordRef}
                type="password"
                autoComplete="current-password"
                value={password}
                disabled={busy || approved}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT}
              />
            </label>
            <label className="text-text-muted flex flex-col gap-1 text-xs">
              Authenticator code
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                disabled={busy || approved}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                className={INPUT}
              />
            </label>
            <span className="text-text-faint text-2xs">
              You can also approve this on the desktop.
            </span>
          </>
        )}
        {error !== '' && (
          <span role="alert" className="text-danger text-xs">
            {error}
          </span>
        )}
        {approved && (
          <span role="status" className="text-success text-xs">
            Approved.
          </span>
        )}
        <div className="flex justify-end gap-2">
          {ended ? (
            <button type="button" className={BUTTON} onClick={() => setClosed(true)}>
              Close
            </button>
          ) : (
            <>
              <button type="button" className={BUTTON} disabled={approved} onClick={cancelStepUp}>
                Cancel
              </button>
              <button
                type="submit"
                className={PRIMARY}
                disabled={busy || approved || password === '' || code.length !== 6}
              >
                Approve
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  )
}
