import { useState } from 'react'
import type { RemoteAccessState } from '../../stores/useRemoteStore'
import { QrCode } from '../ui/QrCode'
import { Button } from '../ui/Button'
import { FadeText } from '../ui/FadeText'
import { ListRow, SettingGroup } from '../ui/SettingRow'
import { TextInput } from '../ui/TextInput'
import { Toggle } from '../ui/Toggle'
import { CopyButton } from './CopyButton'

type Tunnel = RemoteAccessState['tunnel']

interface Props {
  tunnel: Tunnel
  /** The tunnel carries the listener, so it is offered only while that runs. */
  listening: boolean
  disabled: boolean
  onStart: () => void
  onStop: () => void
  /** Saves the named tunnel; resolves true when the backend accepted it. */
  onSaveNamed: (hostname: string, port: number, token: string) => Promise<boolean>
  onForgetNamed: () => void
}

/** Anything but off or failed is a tunnel that is up or on its way up. */
function isOn(status: string): boolean {
  return status === 'downloading' || status === 'starting' || status === 'running'
}

/** A named tunnel is configured once it has a hostname and a stored token. */
function isNamed(tunnel: Tunnel): boolean {
  return tunnel.named.hostname !== '' && tunnel.named.tokenSet
}

const PORT_MIN = 1024
const PORT_MAX = 65535

function Progress({ tunnel }: { tunnel: Tunnel }) {
  switch (tunnel.status) {
    case 'downloading':
      return (
        <p className="text-text-muted m-0 py-2 text-xs">
          Downloading cloudflared {tunnel.version}: {tunnel.percent}%
        </p>
      )
    case 'starting':
      return <p className="text-text-muted m-0 py-2 text-xs">Opening the tunnel.</p>
    case 'running':
      return (
        <>
          <ListRow label="Address">
            <span className="text-text-primary max-w-72 min-w-0">
              <FadeText>{tunnel.url}</FadeText>
            </span>
            <CopyButton text={tunnel.url} />
          </ListRow>
          <div className="flex items-start gap-4 py-3">
            {tunnel.url && <QrCode text={tunnel.url} />}
            <p className="text-text-muted m-0 text-xs">
              {isNamed(tunnel)
                ? 'The address stays the same across runs, and a device approved through it stays approved.'
                : 'The address is new every time. A device approved through it is forgotten when the tunnel closes, and is approved again on the next one.'}
            </p>
          </div>
        </>
      )
    case 'failed':
      return (
        <div role="alert" className="text-danger bg-danger/10 my-2 px-3 py-2 text-xs">
          <p className="m-0">The tunnel did not open.</p>
          <pre className="text-2xs m-0 mt-1 max-h-24 overflow-auto font-mono break-all whitespace-pre-wrap">
            {tunnel.error}
          </pre>
        </div>
      )
    default:
      return null
  }
}

interface NamedProps {
  named: Tunnel['named']
  /** The form is locked while a tunnel runs: the backend refuses a change then too. */
  locked: boolean
  onSave: Props['onSaveNamed']
  onForget: () => void
}

/**
 * The named tunnel's form (#512): a hostname the user routed in their own
 * Cloudflare dashboard, the loopback port that route points at, and the tunnel
 * token. Shown collapsed to one line once saved. The token field is a password
 * field and is cleared after a save; the backend never sends it back, only
 * whether one is stored, so an empty field on a later save keeps it.
 */
function NamedForm({ named, locked, onSave, onForget }: NamedProps) {
  const configured = named.hostname !== '' && named.tokenSet
  const [editing, setEditing] = useState(false)
  const [hostname, setHostname] = useState(named.hostname)
  const [port, setPort] = useState(named.port ? String(named.port) : '')
  const [token, setToken] = useState('')

  const portNumber = Number(port)
  const portOk = /^\d+$/.test(port) && portNumber >= PORT_MIN && portNumber <= PORT_MAX
  // A first save needs a token; a later one may keep the stored one.
  const canSave = hostname.trim() !== '' && portOk && (token !== '' || named.tokenSet)

  const save = async () => {
    if (await onSave(hostname.trim(), portNumber, token)) {
      setToken('')
      setEditing(false)
    }
  }

  if (configured && !editing) {
    return (
      <ListRow label="Your own address" sub={`${named.hostname} on port ${named.port}`}>
        <Button
          disabled={locked}
          onClick={() => {
            setHostname(named.hostname)
            setPort(String(named.port))
            setEditing(true)
          }}
        >
          Change
        </Button>
        <Button variant="danger" disabled={locked} onClick={onForget}>
          Forget token
        </Button>
      </ListRow>
    )
  }

  return (
    <>
      <ListRow label="Hostname">
        <TextInput
          autoComplete="off"
          label="Hostname"
          placeholder="dash.example.net"
          value={hostname}
          disabled={locked}
          onChange={(e) => setHostname(e.target.value)}
          className="w-56 py-1.5"
        />
      </ListRow>
      <ListRow label="Port">
        <TextInput
          inputMode="numeric"
          autoComplete="off"
          label="Port"
          placeholder="443"
          value={port}
          disabled={locked}
          onChange={(e) => setPort(e.target.value)}
          className="w-20 py-1.5"
        />
      </ListRow>
      <ListRow label="Tunnel token">
        <TextInput
          type="password"
          autoComplete="off"
          label="Tunnel token"
          placeholder={named.tokenSet ? 'Keep the stored token' : 'Tunnel token'}
          value={token}
          disabled={locked}
          onChange={(e) => setToken(e.target.value)}
          className="w-56 py-1.5"
        />
      </ListRow>
      <ListRow label="">
        {configured && (
          <Button variant="quiet" disabled={locked} onClick={() => setEditing(false)}>
            Cancel
          </Button>
        )}
        <Button disabled={locked || !canSave} onClick={() => void save()}>
          Save
        </Button>
      </ListRow>
    </>
  )
}

/**
 * The public way in (#46): a Cloudflare tunnel to the loopback listener, a
 * quick one by default or the user's own named one once configured (#512).
 * The address is public, the sign-in is what stands in front of the
 * dashboard, and Cloudflare terminates the TLS and so can read what passes,
 * the password included. The row keeps that last part, a warning nothing
 * else gives; the rest is for the docs Settings reference (#653).
 */
export function TunnelSection({
  tunnel,
  listening,
  disabled,
  onStart,
  onStop,
  onSaveNamed,
  onForgetNamed,
}: Props) {
  const on = isOn(tunnel.status)
  return (
    <SettingGroup title="Reach it from anywhere">
      {/* The one line kept from the old description: it is a warning, not an
          explanation, and nothing else tells the user. */}
      <ListRow
        label="Tunnel"
        sub={`Cloudflare carries the traffic and can read it, your password included.${listening ? '' : ' Switch remote access on first.'}`}
      >
        <Toggle
          label="Tunnel"
          checked={on}
          disabled={disabled || (!listening && !on)}
          onChange={(next) => (next ? onStart() : onStop())}
        />
      </ListRow>
      <Progress tunnel={tunnel} />
      <NamedForm
        named={tunnel.named}
        locked={disabled || on}
        onSave={onSaveNamed}
        onForget={onForgetNamed}
      />
    </SettingGroup>
  )
}
