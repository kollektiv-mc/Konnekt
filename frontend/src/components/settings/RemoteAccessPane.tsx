import { useState } from 'react'
import { useRemoteStore } from '../../stores/useRemoteStore'
import type { RemoteDevice } from '../../stores/useRemoteStore'
import { relativeMs } from '../../lib/format'
import { BrowserOpenURL } from '../../../wailsjs/runtime/runtime'
import { Button } from '../ui/Button'
import { FadeText } from '../ui/FadeText'
import { ListRow, SettingGroup, ToggleRow } from '../ui/SettingRow'
import { Tag } from '../ui/Tag'
import { TextInput } from '../ui/TextInput'
import { AuthenticatorSection } from './AuthenticatorSection'
import { ClaudeSection } from './ClaudeSection'
import { PendingDeviceCard } from './PendingDeviceCard'
import { TunnelSection } from './TunnelSection'

// The listener binds loopback and serves plain HTTP; there is no TLS to name.
const LISTENER_SCHEME = 'http:'
const MIN_PASSWORD = 12

/** "Nobody connected", "1 browser connected", "3 browsers connected". */
function clientsLine(clients: number): string {
  if (clients <= 0) return 'Nobody connected'
  return clients === 1 ? '1 browser connected' : `${clients} browsers connected`
}

function lastSignedIn(device: RemoteDevice): string {
  return device.lastSeen ? `Last signed in ${relativeMs(device.lastSeen)}` : 'Never signed in'
}

function AddressRow({ addr, clients }: { addr: string; clients: number }) {
  const url = `${LISTENER_SCHEME}//${addr}`

  const open = () => {
    try {
      BrowserOpenURL(url)
    } catch {
      /* non-Wails context */
    }
  }

  return (
    <ListRow label="This network" sub={clientsLine(clients)}>
      <span className="text-text-primary max-w-56 min-w-0">
        <FadeText copy={url} copyLabel="Copy address">
          {addr}
        </FadeText>
      </span>
      <Button onClick={open}>Open</Button>
    </ListRow>
  )
}

export function RemoteAccessPane() {
  const {
    access,
    loaded,
    error,
    start,
    stop,
    startTunnel,
    stopTunnel,
    saveNamedTunnel,
    forgetNamedTunnel,
    setPassword,
    removeDevice,
    revokeSessions,
    approveDevice,
    denyDevice,
    setLocalMCPEnabled,
    setConnectorsEnabled,
    revokeGrant,
    revokeAllGrants,
    beginAuthenticator,
    confirmAuthenticator,
    removeAuthenticator,
    setStepUp,
  } = useRemoteStore()
  const [busy, setBusy] = useState(false)
  const [password, setPasswordText] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)

  // Every action records a refusal in the store's `error`, shown in the banner
  // above, so the catch only stops the rejection going unhandled.
  const run = async (call: () => Promise<void>): Promise<boolean> => {
    setBusy(true)
    try {
      await call()
      return true
    } catch {
      return false
    } finally {
      setBusy(false)
    }
  }

  // A wrong code rejects so the form keeps its field; `busy` still clears.
  const confirmCode = async (code: string) => {
    setBusy(true)
    try {
      await confirmAuthenticator(code)
    } finally {
      setBusy(false)
    }
  }

  const beginSetup = async () => {
    setBusy(true)
    try {
      return await beginAuthenticator()
    } finally {
      setBusy(false)
    }
  }

  const submitPassword = async () => {
    if (await run(() => setPassword(password))) {
      setPasswordText('')
      setChangingPassword(false)
    }
  }

  const disabled = !loaded || busy
  const passwordSet = access.passwordSet
  const devices = access.devices
  const pending = access.pendingDevices

  return (
    // The board spaces this pane's title 20px from its content, 4px under the
    // pane's 24px gap.
    <div className="-mt-1 flex flex-col gap-6">
      {error && (
        <div role="alert" className="text-danger bg-danger/10 px-3 py-2 text-xs">
          Couldn&apos;t do that: {error}
        </div>
      )}

      {pending.map((request) => (
        <PendingDeviceCard
          key={request.id}
          request={request}
          onApprove={(name) => approveDevice(request.id, name)}
          onDeny={() => denyDevice(request.id)}
        />
      ))}

      <div className="grid grid-cols-2 items-start gap-8 max-lg:grid-cols-1">
        <div className="flex min-w-0 flex-col gap-6">
          <SettingGroup title="Access">
            <ToggleRow
              label="Remote access"
              sub={passwordSet ? undefined : 'Set a password first.'}
              checked={access.running}
              disabled={disabled || !passwordSet}
              onChange={(on) => void run(on ? start : stop)}
            />
            {access.running && <AddressRow addr={access.addr} clients={access.clients} />}
            <ListRow label="Password">
              {passwordSet && <span className="text-text-muted tracking-[2px]">••••••••••••</span>}
              <Button disabled={disabled} onClick={() => setChangingPassword((v) => !v)}>
                {passwordSet ? 'Change' : 'Set'}
              </Button>
            </ListRow>
            {(changingPassword || !passwordSet) && (
              <ListRow
                label=""
                sub={passwordSet ? 'Changing it signs every device out.' : undefined}
              >
                <TextInput
                  type="password"
                  autoComplete="new-password"
                  label="New password"
                  placeholder="At least 12 characters"
                  value={password}
                  disabled={disabled}
                  onChange={(e) => setPasswordText(e.target.value)}
                  className="w-56 py-1.5"
                />
                <Button
                  disabled={disabled || password.length < MIN_PASSWORD}
                  onClick={() => void submitPassword()}
                >
                  {passwordSet ? 'Change password' : 'Set password'}
                </Button>
              </ListRow>
            )}
          </SettingGroup>

          <TunnelSection
            tunnel={access.tunnel}
            listening={access.running}
            disabled={disabled}
            onStart={() => void run(startTunnel)}
            onStop={() => void run(stopTunnel)}
            onSaveNamed={(hostname, port, token) =>
              run(() => saveNamedTunnel(hostname, port, token))
            }
            onForgetNamed={() => void run(forgetNamedTunnel)}
          />

          {passwordSet && (
            <AuthenticatorSection
              enrolled={access.authenticator.enrolled}
              stepUp={access.authenticator.stepUp}
              disabled={disabled}
              onBegin={beginSetup}
              onConfirm={confirmCode}
              onStepUp={(on) => void run(() => setStepUp(on))}
              onRemove={() => void run(removeAuthenticator)}
            />
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <SettingGroup title="Approved devices">
            {devices.length === 0 && (
              <ListRow label="No device yet" sub="Sign in from a browser and approve it here" />
            )}
            {devices.map((device) => (
              <ListRow
                key={device.id}
                label={
                  <span className="flex items-center gap-2">
                    {device.name}
                    {device.sessions > 0 && <Tag>Signed in</Tag>}
                  </span>
                }
                sub={lastSignedIn(device)}
              >
                <Button
                  disabled={disabled}
                  onClick={() => void run(() => removeDevice(device.id))}
                  aria-label={`Remove ${device.name}`}
                >
                  Remove
                </Button>
              </ListRow>
            ))}
            {devices.length > 0 && (
              <ListRow label="Sign out everywhere" sub="Devices stay approved">
                <Button
                  disabled={disabled}
                  onClick={() => void run(revokeSessions)}
                  aria-label="Sign out everywhere"
                >
                  Sign out
                </Button>
              </ListRow>
            )}
          </SettingGroup>

          <ClaudeSection
            local={access.localMcp}
            connectors={access.connectors}
            passwordSet={passwordSet}
            disabled={disabled}
            onLocal={(on) => void run(() => setLocalMCPEnabled(on))}
            onConnectors={(on) => void run(() => setConnectorsEnabled(on))}
            onRevoke={(id) => void run(() => revokeGrant(id))}
            onRevokeAll={() => void run(revokeAllGrants)}
          />
        </div>
      </div>
    </div>
  )
}
