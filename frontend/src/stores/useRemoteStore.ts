import { create } from 'zustand'
import { errMsg } from '../lib/ipc'
import {
  AnswerRemoteApproval,
  BeginAuthenticatorSetup,
  ConfirmAuthenticator,
  ApproveRemoteDevice,
  DenyRemoteDevice,
  ForgetRemoteTunnel,
  GetRemoteAccessState,
  RemoveAuthenticator,
  RemoveRemoteDevice,
  RevokeAllRemoteGrants,
  RevokeRemoteGrant,
  RevokeRemoteSessions,
  SaveRemoteTunnel,
  SetLocalMCPEnabled,
  SetRemoteConnectorsEnabled,
  SetRemotePassword,
  SetRemoteStepUp,
  StartRemoteAccess,
  StartRemoteTunnel,
  StopRemoteAccess,
  StopRemoteTunnel,
} from '../../wailsjs/go/main/App'
import type { models } from '../../wailsjs/go/models'

/** The generated classes without their converter methods, so a plain object is one too. */
export type TunnelState = Omit<models.TunnelState, 'convertValues'>
export type NamedTunnel = models.NamedTunnel
export type ConnectorsState = Omit<models.ConnectorsState, 'convertValues'>
export type RemoteGrant = models.RemoteGrant
export type LocalMCPState = models.LocalMCPState
export type RemoteAccessState = Omit<
  models.RemoteAccessState,
  'convertValues' | 'tunnel' | 'connectors' | 'localMcp'
> & {
  tunnel: TunnelState
  connectors: ConnectorsState
  localMcp: LocalMCPState
}
export type RemoteDevice = models.RemoteDevice
export type RemotePendingDevice = models.RemotePendingDevice
export type RemoteApproval = models.RemoteApproval
/** The key and otpauth URI of an enrolment in progress. Held by the caller, never the store. */
export type AuthenticatorSetup = models.AuthenticatorSetup

/** Remote Access as a fresh install has it: off, no password, nobody known. */
const OFF: RemoteAccessState = {
  passwordSet: false,
  running: false,
  addr: '',
  clients: 0,
  devices: [],
  pendingDevices: [],
  approvals: [],
  tunnel: {
    status: 'off',
    url: '',
    error: '',
    percent: 0,
    version: '',
    named: { hostname: '', port: 0, tokenSet: false },
  },
  connectors: { enabled: false, url: '', grants: [] },
  localMcp: { enabled: false, running: false, addr: '', command: '', executable: '' },
  authenticator: { enrolled: false, stepUp: false },
}

interface RemoteStore {
  /** What the desktop shows about Remote Access. The getter twin of `remote:changed`. */
  access: RemoteAccessState
  /** False until the first read has answered, so a pane can tell "off" from "not known yet". */
  loaded: boolean
  /** The last action the backend refused, or a failed read. Cleared by the next action. */
  error: string | null

  refresh: () => Promise<void>
  setPassword: (password: string) => Promise<void>
  start: () => Promise<void>
  stop: () => Promise<void>
  /** Returns once the tunnel has started coming up; `access.tunnel` reports the rest. */
  startTunnel: () => Promise<void>
  stopTunnel: () => Promise<void>
  /** Configures the named tunnel (#512). An empty token keeps the stored one. */
  saveNamedTunnel: (hostname: string, port: number, token: string) => Promise<void>
  /** Deletes the token and the configuration; the switch runs a quick tunnel again. */
  forgetNamedTunnel: () => Promise<void>
  approveDevice: (requestId: string, name: string) => Promise<void>
  denyDevice: (requestId: string) => Promise<void>
  removeDevice: (deviceId: string) => Promise<void>
  revokeSessions: () => Promise<void>
  answerApproval: (id: string, allow: boolean) => Promise<void>
  /** "Allow Claude on this computer" (#511): the loopback bridge endpoint. */
  setLocalMCPEnabled: (on: boolean) => Promise<void>
  /** "Allow Claude connectors" (#513): the MCP endpoint on the listener. */
  setConnectorsEnabled: (on: boolean) => Promise<void>
  /** Ends one connector's grant (#514); it signs in again from scratch. */
  revokeGrant: (id: string) => Promise<void>
  revokeAllGrants: () => Promise<void>
  /**
   * Starts an authenticator enrolment. Resolves with the key to show once, or
   * null when the backend refused (the reason is in `error`). Nothing of it is
   * kept here, so the secret lives only as long as the caller holds it.
   */
  beginAuthenticator: () => Promise<AuthenticatorSetup | null>
  /** Finishes the enrolment with a code from the app; a wrong code rejects. */
  confirmAuthenticator: (code: string) => Promise<void>
  removeAuthenticator: () => Promise<void>
  /** Switches approving admin calls by password and code on or off. */
  setStepUp: (on: boolean) => Promise<void>
}

/**
 * The desktop's side of Remote Access (#47): the listener's state, the devices
 * that may sign in, the ones waiting to, and the admin-tier calls waiting on a
 * yes. `hooks/useRemoteSync.ts` keeps it fresh from `remote:changed`; nothing
 * here subscribes.
 *
 * Nothing is optimistic. Every action is a decision about who may reach the
 * host, so the store shows what the backend says happened and not what was
 * asked for: an action awaits its call, then reads the state back. A refusal
 * is recorded in `error` and rethrown, so the caller keeps its form open
 * (`.claude/rules/ipc.md`).
 *
 * A browser served by the listener never mounts any of this: every method
 * below is one a remote client cannot call (`remote_methods.go`).
 */
export const useRemoteStore = create<RemoteStore>((set, get) => {
  const act = async (call: () => Promise<void>) => {
    set({ error: null })
    try {
      await call()
    } catch (e) {
      set({ error: errMsg(e) })
      throw e
    }
    await get().refresh()
  }

  return {
    access: OFF,
    loaded: false,
    error: null,

    refresh: async () => {
      try {
        const access = await GetRemoteAccessState()
        set({ access, loaded: true })
      } catch (e) {
        set({ error: errMsg(e), loaded: true })
      }
    },

    setPassword: (password) => act(() => SetRemotePassword(password)),
    start: () => act(() => StartRemoteAccess()),
    stop: () => act(() => StopRemoteAccess()),
    startTunnel: () => act(() => StartRemoteTunnel()),
    stopTunnel: () => act(() => StopRemoteTunnel()),
    saveNamedTunnel: (hostname, port, token) => act(() => SaveRemoteTunnel(hostname, port, token)),
    forgetNamedTunnel: () => act(() => ForgetRemoteTunnel()),
    approveDevice: (requestId, name) => act(() => ApproveRemoteDevice(requestId, name)),
    denyDevice: (requestId) => act(() => DenyRemoteDevice(requestId)),
    removeDevice: (deviceId) => act(() => RemoveRemoteDevice(deviceId)),
    revokeSessions: () => act(() => RevokeRemoteSessions()),
    answerApproval: (id, allow) => act(() => AnswerRemoteApproval(id, allow)),
    setLocalMCPEnabled: (on) => act(() => SetLocalMCPEnabled(on)),
    setConnectorsEnabled: (on) => act(() => SetRemoteConnectorsEnabled(on)),
    revokeGrant: (id) => act(() => RevokeRemoteGrant(id)),
    revokeAllGrants: () => act(() => RevokeAllRemoteGrants()),

    beginAuthenticator: async () => {
      set({ error: null })
      try {
        return await BeginAuthenticatorSetup()
      } catch (e) {
        set({ error: errMsg(e) })
        return null
      }
    },
    confirmAuthenticator: (code) => act(() => ConfirmAuthenticator(code)),
    removeAuthenticator: () => act(() => RemoveAuthenticator()),
    setStepUp: (on) => act(() => SetRemoteStepUp(on)),
  }
})
