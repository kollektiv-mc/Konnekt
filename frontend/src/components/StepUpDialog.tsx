import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useRemoteClient } from '../hooks/useRemoteClient'
import { cancelStepUp, submitStepUp } from '../lib/remoteRuntime'
import { useDialogFocus } from '../hooks/useDialogFocus'
import { Button } from './ui/Button'
import { Dialog, DialogActions } from './ui/Dialog'
import { FormField } from './ui/FormField'
import { TextInput } from './ui/TextInput'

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
  const form = useRef<HTMLFormElement>(null)
  useDialogFocus(form, 'input', method)

  // Escape and a click outside end it the way its own button does.
  const dismiss = () => (ended ? setClosed(true) : cancelStepUp())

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
    <Dialog
      open={!closed}
      onClose={dismiss}
      title={humanizeMethod(method)}
      layer="z-dialog"
      size="sm"
    >
      <form ref={form} onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        {!ended && (
          <>
            <FormField label="Password">
              <TextInput
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                disabled={busy || approved}
                onChange={(e) => setPassword(e.target.value)}
              />
            </FormField>
            <FormField label="Authenticator code">
              <TextInput
                label="Authenticator code"
                mono
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                disabled={busy || approved}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
            </FormField>
            <span className="text-text-muted text-xs">
              You can also approve this on the desktop.
            </span>
          </>
        )}
        {error !== '' && (
          <span role="alert" className="text-danger">
            {error}
          </span>
        )}
        {approved && (
          <span role="status" className="text-success">
            Approved.
          </span>
        )}
        <DialogActions>
          {ended ? (
            <Button onClick={() => setClosed(true)}>Close</Button>
          ) : (
            <>
              <Button disabled={approved} onClick={cancelStepUp}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="accent"
                disabled={busy || approved || password === '' || code.length !== 6}
              >
                Approve
              </Button>
            </>
          )}
        </DialogActions>
      </form>
    </Dialog>
  )
}
