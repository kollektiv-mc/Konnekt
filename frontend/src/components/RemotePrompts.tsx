import { useEffect, useMemo, useRef, useState } from 'react'
import { useRemoteStore } from '../stores/useRemoteStore'
import type { RemoteApproval, RemotePendingDevice } from '../stores/useRemoteStore'
import { emitRequestNotification } from '../lib/notify'
import { useDialogFocus } from '../hooks/useDialogFocus'
import { useRetained } from '../hooks/usePresence'
import { Button } from './ui/Button'
import { Dialog, DialogActions } from './ui/Dialog'
import { FormField } from './ui/FormField'
import { TextInput } from './ui/TextInput'

type Waiting =
  | { kind: 'approval'; id: string; at: number; approval: RemoteApproval }
  | { kind: 'device'; id: string; at: number; request: RemotePendingDevice }

/** Everything waiting on the desktop, approvals first, each group oldest first. */
function waitingItems(
  approvals: RemoteApproval[] | null | undefined,
  pending: RemotePendingDevice[] | null | undefined,
): Waiting[] {
  const a: Waiting[] = (approvals ?? []).map((approval) => ({
    kind: 'approval',
    id: approval.id,
    at: approval.requestedAt,
    approval,
  }))
  const d: Waiting[] = (pending ?? []).map((request) => ({
    kind: 'device',
    id: request.id,
    at: request.requestedAt,
    request,
  }))
  const byAge = (x: Waiting, y: Waiting) => x.at - y.at
  return [...a.sort(byAge), ...d.sort(byAge)]
}

/** The desktop prompt's method for a connector's sign-in (remote_oauth.go). */
const CONSENT_METHOD = 'ConnectorSignIn'
/** The one catalog tool that asks on every call (mcp_tools.go). */
const CONSOLE_METHOD = 'SendCommand'

/** What is being asked, in the title: an MCP request names its kind, the rest is a change. */
function approvalTitle(approval: RemoteApproval): string {
  switch (approval.method) {
    case CONSENT_METHOD:
      return `${approval.device} wants to connect to Konnekt`
    case CONSOLE_METHOD:
      return `${approval.device} wants to run a console command`
    default:
      return `${approval.device} wants to make a change`
  }
}

function approvalNotice(approval: RemoteApproval): string {
  switch (approval.method) {
    case CONSENT_METHOD:
      return `${approval.device} is asking to connect to Konnekt`
    case CONSOLE_METHOD:
      return `${approval.device} is asking to run a console command`
    default:
      return `${approval.device} is asking to make a change through remote access`
  }
}

/** One argument as the call sent it, indented when it is JSON and verbatim when it is not. */
function pretty(arg: string): string {
  try {
    return JSON.stringify(JSON.parse(arg), null, 2)
  } catch {
    return arg
  }
}

/**
 * The prompts Remote Access raises on the desktop: a browser that gave the
 * right password and waits to be named, and an approved device asking for an
 * admin-tier call. Both need an answer whether or not Settings is open, so this
 * is mounted once in App and reads the store `useRemoteSync` keeps fresh.
 *
 * One dialog at a time, the oldest waiting item, approvals first. It is a
 * dialog (z-dialog) because it is raised by an event rather than a click and
 * has to beat an open modal, as EulaModal does (lib/layers.ts). Unlike every
 * other dialog a backdrop click or Escape does not close it: an unanswered
 * security prompt must not vanish by accident. A device request expires by
 * itself after five minutes and an approval is refused after 90 seconds, so leaving
 * one alone is safe and is also an answer.
 *
 * The arguments of an approval are shown here and nowhere else: not logged,
 * and not in the notification that tells the person to look.
 */
export function RemotePrompts() {
  const approvals = useRemoteStore((s) => s.access.approvals)
  const pending = useRemoteStore((s) => s.access.pendingDevices)
  // Memoised: `useRetained` compares by identity, and a fresh object each render would loop.
  const items = useMemo(() => waitingItems(approvals, pending), [approvals, pending])
  const current = items[0] ?? null
  // Kept through the closing fade, when nothing waits any more.
  const shown = useRetained(current)

  // Ids already announced, so a refresh that re-sends the same item does not
  // notify twice. The text names no argument and no code: a notification outlives
  // the dialog and is readable on a locked screen.
  const announced = useRef(new Set<string>())
  useEffect(() => {
    for (const item of items) {
      if (announced.current.has(item.id)) continue
      announced.current.add(item.id)
      emitRequestNotification(
        'warn',
        item.kind === 'device'
          ? 'A device is waiting to be approved for remote access'
          : approvalNotice(item.approval),
      )
    }
  }, [items])

  if (!shown) return null

  return (
    <Dialog
      open={current !== null}
      onClose={ignore}
      title={
        shown.kind === 'approval' ? approvalTitle(shown.approval) : 'A new device wants to connect'
      }
      layer="z-dialog"
      size={shown.kind === 'approval' ? 'md' : 'sm'}
    >
      {items.length > 1 && (
        <span className="text-text-muted -mt-2 text-xs">1 of {items.length} waiting</span>
      )}
      {shown.kind === 'approval' ? (
        <ApprovalPrompt key={shown.id} approval={shown.approval} />
      ) : (
        <DevicePrompt key={shown.id} request={shown.request} />
      )}
    </Dialog>
  )
}

// An unanswered security prompt does not close on Escape or a click outside.
function ignore() {}

function DevicePrompt({ request }: { request: RemotePendingDevice }) {
  const approveDevice = useRemoteStore((s) => s.approveDevice)
  const denyDevice = useRemoteStore((s) => s.denyDevice)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trimmed = name.trim()

  // The name field, so the person can type straight away. Keyed on the request:
  // a second device replaces this one in place and the focus follows it.
  useDialogFocus(root, 'input', request.id)

  const run = async (call: () => Promise<void>) => {
    setBusy(true)
    try {
      await call()
    } catch {
      // The store recorded the refusal in its `error`; the form stays as it was.
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={root} className="flex flex-col gap-4">
      <p className="text-text-secondary m-0">Approve it only if this code is on your own screen.</p>
      <div className="flex flex-col gap-1">
        <span className="text-text-primary font-mono text-2xl font-semibold tracking-widest">
          {request.code}
        </span>
        {request.userAgent && (
          <span className="text-text-muted text-xs break-words">{request.userAgent}</span>
        )}
      </div>
      <FormField label="Device name">
        <TextInput
          label="Device name"
          placeholder="Name this device"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </FormField>
      <DialogActions>
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => void run(() => denyDevice(request.id))}
        >
          Deny
        </Button>
        <Button
          variant="accent"
          disabled={trimmed === '' || busy}
          onClick={() => void run(() => approveDevice(request.id, trimmed))}
        >
          Approve
        </Button>
      </DialogActions>
    </div>
  )
}

function ApprovalPrompt({ approval }: { approval: RemoteApproval }) {
  const answerApproval = useRemoteStore((s) => s.answerApproval)
  const error = useRemoteStore((s) => s.error)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const root = useRef<HTMLDivElement>(null)

  // A clock, not data: it only re-renders the countdown. The backend refuses the
  // call itself at expiresAt; this just says how long is left.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // Deny, the safe default: an Enter or a space pressed by accident refuses.
  useDialogFocus(root, '[data-deny]', approval.id)

  const secondsLeft = Math.max(0, Math.ceil((approval.expiresAt - now) / 1000))

  const answer = async (allow: boolean) => {
    setBusy(true)
    try {
      await answerApproval(approval.id, allow)
    } catch {
      // The store has recorded the refusal in `error`, which renders under the
      // buttons, and the call is still waiting, so the prompt stays up.
      setBusy(false)
    }
  }

  return (
    <div ref={root} className="flex flex-col gap-4">
      {approval.method !== CONSENT_METHOD && (
        <span className="text-text-primary font-mono text-xs">{approval.method}</span>
      )}
      <p className="text-text-secondary m-0">{approval.reason}</p>

      {approval.args.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-text-secondary">What it sent</span>
          <div className="bg-canvas max-h-60 overflow-auto p-3">
            {approval.args.map((a, i) => (
              <pre
                key={i}
                className="text-text-secondary m-0 font-mono text-xs break-all whitespace-pre-wrap"
              >
                {pretty(a)}
              </pre>
            ))}
          </div>
        </div>
      )}

      <span className="text-text-muted text-xs">Refused in {secondsLeft}s if you do nothing</span>

      {error && (
        <span role="alert" className="text-danger">
          {error}
        </span>
      )}

      <DialogActions>
        <Button data-deny variant="danger" disabled={busy} onClick={() => void answer(false)}>
          Deny
        </Button>
        <Button variant="accent" disabled={busy} onClick={() => void answer(true)}>
          {approval.method === CONSENT_METHOD ? 'Allow' : 'Allow once'}
        </Button>
      </DialogActions>
    </div>
  )
}
