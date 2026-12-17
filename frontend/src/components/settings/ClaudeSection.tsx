import type { ConnectorsState, LocalMCPState, RemoteGrant } from '../../stores/useRemoteStore'
import { relativeMs } from '../../lib/format'
import { Button } from '../ui/Button'
import { FadeText } from '../ui/FadeText'
import { ListRow, SettingGroup, ToggleRow } from '../ui/SettingRow'
import { CopyButton } from './CopyButton'
import {
  claudeCodeHttpLine,
  claudeCodeStdioLine,
  claudeDesktopEntry,
  scopesLine,
} from './claudeSetup'

interface Props {
  local: LocalMCPState
  connectors: ConnectorsState
  /** True once the Remote Access password exists; a connector signs in with it. */
  passwordSet: boolean
  disabled: boolean
  onLocal: (on: boolean) => void
  onConnectors: (on: boolean) => void
  onRevoke: (id: string) => void
  onRevokeAll: () => void
}

function lastUsed(grant: RemoteGrant): string {
  return grant.lastUsed ? `Last used ${relativeMs(grant.lastUsed)}` : 'Not used yet'
}

/** A literal line to copy, in a field on the right of its label. */
function SetupLine({ label, text }: { label: string; text: string }) {
  return (
    <ListRow label={label}>
      <div className="bg-canvas flex w-[300px] shrink-0">
        <span className="text-text-primary min-w-0 flex-1 px-3 py-1.5 font-mono text-xs">
          <FadeText>{text}</FadeText>
        </span>
        <CopyButton text={text} />
      </div>
    </ListRow>
  )
}

/**
 * Claude's two ways into Konnekt's tools (#515), under Remote Access: the
 * bridge on this computer (#511), which is a second loopback listener, and
 * the connector endpoint on the tunnel (#513), which a client signs in to
 * with OAuth (#514). Both are off by default and decided here only. The
 * setup lines are copied rather than typed, since the executable's path is
 * the one thing a person gets wrong.
 */
export function ClaudeSection({
  local,
  connectors,
  passwordSet,
  disabled,
  onLocal,
  onConnectors,
  onRevoke,
  onRevokeAll,
}: Props) {
  const grants = connectors.grants ?? []
  // The endpoint needs an address a connector can keep, so the switch waits
  // for a named tunnel (§ S9.10), and for the password every sign-in asks for.
  const connectorsReady = connectors.url !== '' && passwordSet
  const connectorsNote = !passwordSet
    ? 'Set the password first.'
    : connectors.url === ''
      ? 'Set up your own address under Reach it from anywhere first.'
      : undefined

  return (
    <>
      <SettingGroup title="Claude">
        <ToggleRow
          label="Claude on this computer"
          sub={
            local.enabled
              ? local.running
                ? `Listening on ${local.addr}`
                : 'Not listening. Switch it off and on again, or check konnekt.log.'
              : undefined
          }
          checked={local.enabled}
          disabled={disabled}
          onChange={onLocal}
        />
        {local.enabled && (
          <>
            <SetupLine label="Claude Code" text={claudeCodeStdioLine(local.executable)} />
            <SetupLine label="Claude Desktop config" text={claudeDesktopEntry(local.executable)} />
          </>
        )}
        <ToggleRow
          label="Claude connectors"
          sub={connectorsNote}
          checked={connectors.enabled}
          disabled={disabled || (!connectors.enabled && !connectorsReady)}
          onChange={onConnectors}
        />
        {connectors.enabled &&
          (connectors.url !== '' ? (
            <>
              <SetupLine label="Connector URL" text={connectors.url} />
              <SetupLine label="Claude Code" text={claudeCodeHttpLine(connectors.url)} />
            </>
          ) : (
            <ListRow
              label="Connector URL"
              sub="Set up your own address under Reach it from anywhere"
            />
          ))}
      </SettingGroup>

      {connectors.enabled && (
        <SettingGroup title="Connected clients">
          {grants.length === 0 && (
            <ListRow
              label="None yet"
              sub="Add the connector in Claude and sign in, then approve it here"
            />
          )}
          {grants.map((grant) => (
            <ListRow
              key={grant.id}
              label={grant.client}
              sub={`${scopesLine(grant.scopes)}. Connected ${relativeMs(grant.createdAt)}. ${lastUsed(grant)}.${
                grant.redirect ? ` Via ${grant.redirect}.` : ''
              }`}
            >
              <Button
                disabled={disabled}
                onClick={() => onRevoke(grant.id)}
                aria-label={`Revoke ${grant.client}`}
              >
                Revoke
              </Button>
            </ListRow>
          ))}
          {grants.length > 1 && (
            <ListRow label="">
              <Button disabled={disabled} onClick={onRevokeAll}>
                Revoke all
              </Button>
            </ListRow>
          )}
        </SettingGroup>
      )}
    </>
  )
}
