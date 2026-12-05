import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from './ui/Button'
import { DialogActions } from './ui/Dialog'
import { FormField } from './ui/FormField'
import { TextInput } from './ui/TextInput'

interface Props {
  /** `locked`: the session is missing or ended. `unreachable`: the app did not answer at all. */
  state: 'locked' | 'unreachable'
  onUnlocked: () => void
}

const PAGE = 'bg-canvas flex min-h-screen items-center justify-center p-4'
const PANEL = 'bg-overlay shadow-overlay flex w-full max-w-sm flex-col gap-4 p-6'
const TITLE = 'm-0 text-xl font-semibold'

/** `Retry-After` in whole seconds. The HTTP-date form is not one the server sends. */
function retryAfterSeconds(res: Response): number | undefined {
  const raw = res.headers.get('Retry-After')
  return raw !== null && /^\d+$/.test(raw.trim()) ? Number(raw) : undefined
}

const POLL_MS = 2000
const DECLINED = 'The request was declined or has expired. Sign in again.'

/** The approval code in a 202 body, if it has one. A body that is not JSON just has none. */
async function pendingCode(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json()
    if (typeof body === 'object' && body !== null && 'code' in body) {
      return typeof body.code === 'string' ? body.code : ''
    }
  } catch {
    // Not JSON: the desktop still shows the code, so the wait goes on without it.
  }
  return ''
}

/** What a refused sign-in says. Never includes the password, which is not in the reply. */
async function refusal(res: Response): Promise<string> {
  switch (res.status) {
    case 401:
      return 'Wrong password.'
    case 429: {
      const seconds = retryAfterSeconds(res)
      return seconds === undefined
        ? 'Too many attempts. Try again later.'
        : `Too many attempts. Try again in ${seconds} seconds.`
    }
    case 403: {
      const text = (await res.text()).trim().slice(0, 200)
      return text || 'This device was refused.'
    }
    // 405 as well: before the sign-in route exists the listener answers a POST
    // to an unknown path with Method Not Allowed, not Not Found.
    case 404:
    case 405:
      return 'This Konnekt does not accept sign-ins yet.'
    default:
      return `Sign-in failed (${res.status}).`
  }
}

/**
 * The page a browser lands on when the Remote Access listener will not answer
 * its calls (#44). Rendered by `main.tsx` in place of the dashboard, and only
 * ever loaded by a dynamic import, so the desktop bundle does not carry it.
 *
 * The sign-in is a `fetch`, never a native form submission: the CSP's
 * `form-action 'none'` refuses one. The cookie it earns is HttpOnly and set by
 * the server (§ S8.5), so success reloads rather than reading anything back.
 *
 * A right password from a device the desktop has not approved is answered 202
 * with a code. The gate then shows that code and waits for the desktop to
 * approve or decline it (§ S8.6, #45), dropping the password meanwhile.
 */
export function RemoteLoginGate({ state, onUnlocked }: Props) {
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [code, setCode] = useState('')

  // No Wails event channel exists before sign-in, so the wait is polled.
  useEffect(() => {
    if (!pending) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const back = (message: string) => {
      setPending(false)
      setCode('')
      setSubmitting(false)
      setError(message)
    }
    const tick = async () => {
      try {
        const res = await fetch('/api/login/wait', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: '{}',
        })
        if (cancelled) return
        if (res.status === 202) {
          const next = await pendingCode(res)
          if (cancelled) return
          if (next) setCode(next)
        } else if (res.status === 200 || res.status === 204) {
          onUnlocked()
          return
        } else if (res.status === 403) {
          const text = (await res.text()).trim().slice(0, 200)
          if (!cancelled) back(text || DECLINED)
          return
        } else {
          back(`Sign-in failed (${res.status}).`)
          return
        }
      } catch {
        // Network: the next tick retries.
        if (cancelled) return
      }
      timer = setTimeout(() => void tick(), POLL_MS)
    }
    timer = setTimeout(() => void tick(), POLL_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [pending, onUnlocked])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ password }),
      })
      if (res.status === 202) {
        setPassword('')
        setCode(await pendingCode(res))
        setPending(true)
        return
      }
      if (res.ok) {
        onUnlocked()
        return
      }
      setError(await refusal(res))
    } catch {
      setError('Konnekt is unreachable. Check that the app is running and try again.')
    }
    setSubmitting(false)
  }

  if (state === 'unreachable') {
    return (
      <main className={PAGE}>
        <div className={PANEL}>
          <h1 className={TITLE}>Konnekt is unreachable</h1>
          <p className="text-text-secondary m-0">
            This page loaded, but the app did not answer. Check that Konnekt is running and that
            remote access is still switched on.
          </p>
          <DialogActions>
            <Button onClick={() => window.location.reload()}>Retry</Button>
          </DialogActions>
        </div>
      </main>
    )
  }

  if (pending) {
    return (
      <main className={PAGE}>
        <div className={PANEL}>
          <h1 className={TITLE}>Approve this device</h1>
          <div aria-live="polite" className="flex flex-col gap-3">
            <p className="text-text-secondary m-0">
              Open Konnekt on the desktop and approve the device showing this code.
            </p>
            {code && (
              <p className="text-text-primary m-0 font-mono text-2xl font-semibold tracking-widest">
                {code}
              </p>
            )}
          </div>
          <DialogActions>
            <Button
              onClick={() => {
                setPending(false)
                setCode('')
                setSubmitting(false)
              }}
            >
              Cancel
            </Button>
          </DialogActions>
        </div>
      </main>
    )
  }

  return (
    <main className={PAGE}>
      <form onSubmit={submit} className={PANEL}>
        <h1 className={TITLE}>Sign in to this Konnekt</h1>
        <FormField label="Password">
          <TextInput
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormField>
        <p aria-live="polite" className="text-danger m-0 empty:hidden">
          {error}
        </p>
        <DialogActions>
          <Button type="submit" variant="accent" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </DialogActions>
      </form>
    </main>
  )
}
