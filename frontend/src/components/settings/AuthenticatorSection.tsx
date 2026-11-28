import { useMemo, useState } from 'react'
import qrcode from 'qrcode-generator'
import { errMsg } from '../../lib/ipc'
import type { AuthenticatorSetup } from '../../stores/useRemoteStore'
import { Toggle } from '../ui/Toggle'
import { CopyButton } from './CopyButton'
import { ACCENT_BUTTON, DANGER_BUTTON, QUIET_BUTTON, TEXT_INPUT } from './controls'

const CODE_LENGTH = 6
/** Scanners need four modules of light around the code. */
const QUIET_ZONE = 4

/** The key in groups of four, which is how an authenticator app shows it. */
function groupedKey(secret: string): string {
  return secret.replace(/(.{4})(?=.)/g, '$1 ')
}

/**
 * The otpauth URI as a QR code. Drawn dark on light whatever the theme,
 * because a scanner reads contrast, not the app's palette.
 */
function QrCode({ value }: { value: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(value)
    qr.make()
    const count = qr.getModuleCount()
    let d = ''
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) d += `M${c + QUIET_ZONE} ${r + QUIET_ZONE}h1v1h-1z`
      }
    }
    return { size: count + QUIET_ZONE * 2, path: d }
  }, [value])

  return (
    <svg
      role="img"
      aria-label="QR code for the authenticator"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="size-40 shrink-0 rounded"
    >
      <rect width={size} height={size} className="fill-white" />
      <path d={path} className="fill-black" />
    </svg>
  )
}

interface SetupFormProps {
  setup: AuthenticatorSetup
  disabled: boolean
  onConfirm: (code: string) => Promise<void>
  onCancel: () => void
}

function SetupForm({ setup, disabled, onConfirm, onCancel }: SetupFormProps) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setError(null)
    try {
      await onConfirm(code)
    } catch (e) {
      setError(errMsg(e))
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <QrCode value={setup.uri} />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-text-secondary text-xs">Key</span>
          <span className="text-text-primary font-mono text-xs break-all">
            {groupedKey(setup.secret)}
          </span>
          <div>
            <CopyButton text={setup.secret} />
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          aria-label="Code from the app"
          placeholder="6-digit code"
          value={code}
          disabled={disabled}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className={`${TEXT_INPUT} w-32 font-mono`}
        />
        <button
          disabled={disabled || code.length !== CODE_LENGTH}
          onClick={() => void confirm()}
          className={ACCENT_BUTTON}
        >
          Confirm
        </button>
        <button disabled={disabled} onClick={onCancel} className={QUIET_BUTTON}>
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-danger font-mono text-xs">
          {error}
        </p>
      )}
    </div>
  )
}

interface Props {
  enrolled: boolean
  stepUp: boolean
  disabled: boolean
  /** The key and URI to show once, or null when the backend refused. */
  onBegin: () => Promise<AuthenticatorSetup | null>
  /** Rejects on a wrong code. */
  onConfirm: (code: string) => Promise<void>
  onStepUp: (on: boolean) => void
  onRemove: () => void
}

/**
 * Approving an admin call from the remote browser itself, with the password
 * and a 6-digit code (#529, #530). The key is held here while the form is
 * open and dropped on cancel, on confirm and on unmount; it is never shown
 * again.
 */
export function AuthenticatorSection({
  enrolled,
  stepUp,
  disabled,
  onBegin,
  onConfirm,
  onStepUp,
  onRemove,
}: Props) {
  const [setup, setSetup] = useState<AuthenticatorSetup | null>(null)

  const confirm = async (code: string) => {
    await onConfirm(code)
    setSetup(null)
  }

  return (
    <div className="border-border-subtle border-b-hairline py-3">
      <span className="text-text-primary text-sm">Authenticator</span>
      <p className="text-text-muted mt-0.5 text-xs">
        A browser can approve its own changes with the password and a code from an authenticator
        app.
      </p>
      <p className="text-text-muted text-xs">
        If the phone you approve from also holds the authenticator, that phone and the password are
        enough.
      </p>
      {enrolled ? (
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Toggle
              label="Approve by code"
              checked={stepUp}
              disabled={disabled}
              onChange={onStepUp}
            />
            <span className="text-text-secondary text-xs">Approve by code</span>
          </div>
          <button disabled={disabled} onClick={onRemove} className={DANGER_BUTTON}>
            Remove
          </button>
        </div>
      ) : setup ? (
        <SetupForm
          setup={setup}
          disabled={disabled}
          onConfirm={confirm}
          onCancel={() => setSetup(null)}
        />
      ) : (
        <button
          disabled={disabled}
          onClick={() => void onBegin().then(setSetup)}
          className={`${ACCENT_BUTTON} mt-3`}
        >
          Set up
        </button>
      )}
    </div>
  )
}
