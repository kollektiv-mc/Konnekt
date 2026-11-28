import { describe, it, expect, beforeEach, vi } from 'vitest'
import * as App from '../../wailsjs/go/main/App'
import { useRemoteStore } from './useRemoteStore'
import type { RemoteAccessState } from './useRemoteStore'
import { models } from '../../wailsjs/go/models'

vi.mock('../../wailsjs/go/main/App')

const NONE = { hostname: '', port: 0, tokenSet: false }

// The generated class, as the binding returns it.
const state = (over: Partial<RemoteAccessState> = {}): models.RemoteAccessState =>
  models.RemoteAccessState.createFrom({
    passwordSet: true,
    running: true,
    addr: '127.0.0.1:54321',
    clients: 0,
    devices: [],
    pendingDevices: [],
    approvals: [],
    tunnel: { status: 'off', url: '', error: '', percent: 0, version: '2026.9.3', named: NONE },
    connectors: { enabled: false, url: '', grants: [] },
    localMcp: { enabled: false, running: false, addr: '', command: '', executable: '' },
    authenticator: { enrolled: false, stepUp: false },
    ...over,
  })

const initial = useRemoteStore.getState()

describe('useRemoteStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useRemoteStore.setState({ ...initial, loaded: false, error: null })
    vi.mocked(App.GetRemoteAccessState).mockResolvedValue(state())
    for (const fn of [
      App.SetRemotePassword,
      App.StartRemoteAccess,
      App.StopRemoteAccess,
      App.StartRemoteTunnel,
      App.StopRemoteTunnel,
      App.SaveRemoteTunnel,
      App.ForgetRemoteTunnel,
      App.ApproveRemoteDevice,
      App.DenyRemoteDevice,
      App.RemoveRemoteDevice,
      App.RevokeRemoteSessions,
      App.AnswerRemoteApproval,
      App.SetLocalMCPEnabled,
      App.SetRemoteConnectorsEnabled,
      App.RevokeRemoteGrant,
      App.RevokeAllRemoteGrants,
      App.ConfirmAuthenticator,
      App.RemoveAuthenticator,
      App.SetRemoteStepUp,
    ]) {
      vi.mocked(fn).mockResolvedValue(undefined)
    }
  })

  it('starts with the tunnel off', () => {
    expect(initial.access.tunnel.status).toBe('off')
  })

  it('refresh stores the state and marks the store loaded', async () => {
    await useRemoteStore.getState().refresh()
    const s = useRemoteStore.getState()
    expect(s.access.addr).toBe('127.0.0.1:54321')
    expect(s.loaded).toBe(true)
    expect(s.error).toBeNull()
  })

  it('a failed refresh records the error and still marks the store loaded', async () => {
    vi.mocked(App.GetRemoteAccessState).mockRejectedValue(new Error('no backend'))
    await useRemoteStore.getState().refresh()
    const s = useRemoteStore.getState()
    expect(s.error).toBe('no backend')
    expect(s.loaded).toBe(true)
    expect(s.access.running).toBe(false)
  })

  const actions: [string, () => Promise<void>, () => unknown, unknown[]][] = [
    [
      'setPassword',
      () => useRemoteStore.getState().setPassword('correct horse'),
      () => App.SetRemotePassword,
      ['correct horse'],
    ],
    ['start', () => useRemoteStore.getState().start(), () => App.StartRemoteAccess, []],
    ['stop', () => useRemoteStore.getState().stop(), () => App.StopRemoteAccess, []],
    ['startTunnel', () => useRemoteStore.getState().startTunnel(), () => App.StartRemoteTunnel, []],
    ['stopTunnel', () => useRemoteStore.getState().stopTunnel(), () => App.StopRemoteTunnel, []],
    [
      'approveDevice',
      () => useRemoteStore.getState().approveDevice('r1', 'Phone'),
      () => App.ApproveRemoteDevice,
      ['r1', 'Phone'],
    ],
    [
      'denyDevice',
      () => useRemoteStore.getState().denyDevice('r1'),
      () => App.DenyRemoteDevice,
      ['r1'],
    ],
    [
      'removeDevice',
      () => useRemoteStore.getState().removeDevice('d1'),
      () => App.RemoveRemoteDevice,
      ['d1'],
    ],
    [
      'revokeSessions',
      () => useRemoteStore.getState().revokeSessions(),
      () => App.RevokeRemoteSessions,
      [],
    ],
    [
      'answerApproval',
      () => useRemoteStore.getState().answerApproval('a1', true),
      () => App.AnswerRemoteApproval,
      ['a1', true],
    ],
    [
      'setLocalMCPEnabled',
      () => useRemoteStore.getState().setLocalMCPEnabled(true),
      () => App.SetLocalMCPEnabled,
      [true],
    ],
    [
      'setConnectorsEnabled',
      () => useRemoteStore.getState().setConnectorsEnabled(false),
      () => App.SetRemoteConnectorsEnabled,
      [false],
    ],
    [
      'revokeGrant',
      () => useRemoteStore.getState().revokeGrant('g1'),
      () => App.RevokeRemoteGrant,
      ['g1'],
    ],
    [
      'revokeAllGrants',
      () => useRemoteStore.getState().revokeAllGrants(),
      () => App.RevokeAllRemoteGrants,
      [],
    ],
    [
      'confirmAuthenticator',
      () => useRemoteStore.getState().confirmAuthenticator('123456'),
      () => App.ConfirmAuthenticator,
      ['123456'],
    ],
    [
      'removeAuthenticator',
      () => useRemoteStore.getState().removeAuthenticator(),
      () => App.RemoveAuthenticator,
      [],
    ],
    [
      'setStepUp',
      () => useRemoteStore.getState().setStepUp(true),
      () => App.SetRemoteStepUp,
      [true],
    ],
  ]

  it.each(actions)(
    '%s calls its binding and then re-reads the state',
    async (_n, run, binding, args) => {
      await run()
      expect(binding()).toHaveBeenCalledWith(...args)
      expect(App.GetRemoteAccessState).toHaveBeenCalledTimes(1)
      expect(useRemoteStore.getState().loaded).toBe(true)
    },
  )

  it.each(actions)(
    '%s records a refusal, rethrows and does not re-read',
    async (_n, run, binding) => {
      vi.mocked(binding() as typeof App.StartRemoteAccess).mockRejectedValue(new Error('refused'))
      await expect(run()).rejects.toThrow('refused')
      expect(useRemoteStore.getState().error).toBe('refused')
      expect(App.GetRemoteAccessState).not.toHaveBeenCalled()
    },
  )

  it('clears the error when the next action starts', async () => {
    useRemoteStore.setState({ error: 'old refusal' })
    await useRemoteStore.getState().start()
    expect(useRemoteStore.getState().error).toBeNull()
  })
})

describe('useRemoteStore, the named tunnel', () => {
  it('saves the hostname, port and token as given, then reads the state back', async () => {
    await useRemoteStore.getState().saveNamedTunnel('dash.example.net', 48321, 'tok')
    expect(App.SaveRemoteTunnel).toHaveBeenCalledWith('dash.example.net', 48321, 'tok')
    expect(App.GetRemoteAccessState).toHaveBeenCalledTimes(1)
  })

  it('forgets it and reads the state back', async () => {
    await useRemoteStore.getState().forgetNamedTunnel()
    expect(App.ForgetRemoteTunnel).toHaveBeenCalledTimes(1)
    expect(App.GetRemoteAccessState).toHaveBeenCalledTimes(1)
  })

  it('records a refused save and rethrows it', async () => {
    vi.mocked(App.SaveRemoteTunnel).mockRejectedValue(new Error('the hostname is not a DNS name'))
    await expect(
      useRemoteStore.getState().saveNamedTunnel('*.example.net', 48321, 'tok'),
    ).rejects.toThrow()
    expect(useRemoteStore.getState().error).toContain('not a DNS name')
    expect(App.GetRemoteAccessState).not.toHaveBeenCalled()
  })
})

describe('useRemoteStore, beginAuthenticator', () => {
  const setup = models.AuthenticatorSetup.createFrom({ uri: 'otpauth://totp/x', secret: 'ABCD' })

  beforeEach(() => {
    vi.clearAllMocks()
    useRemoteStore.setState({ ...initial, error: null })
  })

  it('returns the setup and keeps none of it in the store', async () => {
    vi.mocked(App.BeginAuthenticatorSetup).mockResolvedValue(setup)
    expect(await useRemoteStore.getState().beginAuthenticator()).toEqual(setup)
    expect(JSON.stringify(useRemoteStore.getState().access)).not.toContain('ABCD')
  })

  it('returns null and records the refusal', async () => {
    vi.mocked(App.BeginAuthenticatorSetup).mockRejectedValue(new Error('set a password first'))
    expect(await useRemoteStore.getState().beginAuthenticator()).toBeNull()
    expect(useRemoteStore.getState().error).toBe('set a password first')
  })
})
