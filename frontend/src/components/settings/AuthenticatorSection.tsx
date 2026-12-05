import { useMemo, useState } from 'react'
import qrcode from 'qrcode-generator'
import { errMsg } from '../../lib/ipc'
import type { AuthenticatorSetup } from '../../stores/useRemoteStore'
import { Button } from '../ui/Button'
import { ListRow, SettingGroup, ToggleRow } from '../ui/SettingRow'
import { TextInput } from '../ui/TextInput'
import { CopyButton } from './CopyButton'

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
      className="size-40 shrink-0"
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
    <div className="flex flex-col gap-3 py-3">
      <div className="flex items-center gap-4">
        <QrCode value={setup.uri} />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <span className="text-text-secondary">Key</span>
          <span className="text-text-primary font-mono text-xs break-all">
            {groupedKey(setup.secret)}
          </span>
          <CopyButton text={setup.secret} />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <TextInput
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          label="Code from the app"
          placeholder="6-digit code"
          value={code}
          disabled={disabled}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="w-32 py-1.5"
        />
        <Button disabled={disabled || code.length !== CODE_LENGTH} onClick={() => void confirm()}>
          Confirm
        </Button>
        <Button variant="quiet" disabled={disabled} onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-danger m-0 font-mono text-xs">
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
    <SettingGroup title="Authenticator">
      {enrolled && (
        <ToggleRow
          label="Approve by code"
          checked={stepUp}
          disabled={disabled}
          onChange={onStepUp}
        />
      )}
      <ListRow label="Authenticator app">
        {enrolled ? (
          <Button disabled={disabled} onClick={onRemove}>
            Remove
          </Button>
        ) : (
          !setup && (
            <Button disabled={disabled} onClick={() => void onBegin().then(setSetup)}>
              Set up
            </Button>
          )
        )}
      </ListRow>
      {!enrolled && setup && (
        <SetupForm
          setup={setup}
          disabled={disabled}
          onConfirm={confirm}
          onCancel={() => setSetup(null)}
        />
      )}
      <p className="text-text-muted m-0 py-2 text-xs">
        If the phone you approve from also holds the authenticator, that phone and the password are
        enough.
      </p>
    </SettingGroup>
  )
}
