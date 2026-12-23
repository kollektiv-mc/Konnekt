import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import * as App from '../../../wailsjs/go/main/App'
import * as ipc from '../../lib/ipc'
import { ServerDetail } from './ServerDetail'
import type { ServerConfig } from '../../types'

vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../lib/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/ipc')>()),
  hasWailsBridge: vi.fn(() => true),
  isRemoteBrowser: vi.fn(() => false),
}))

afterEach(cleanup)

const cfg: ServerConfig = {
  id: 'srv1',
  name: 'smp',
  jarPath: '',
  jvmArgs: [],
  workingDir: '/srv/smp',
  mcVersion: '1.21.1',
  loader: 'neoforge',
  loaderVersion: '21.1.72',
}

describe('ServerDetail folder buttons', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(App.GetServerSummary).mockResolvedValue(null as never)
    vi.mocked(App.OpenServerFolder).mockResolvedValue()
    vi.mocked(App.OpenServerLogs).mockResolvedValue()
    vi.mocked(ipc.isRemoteBrowser).mockReturnValue(false)
  })

  it('opens the server folder and its logs for this server', () => {
    render(<ServerDetail config={cfg} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open folder' }))
    fireEvent.click(screen.getByRole('button', { name: 'Open logs' }))
    expect(App.OpenServerFolder).toHaveBeenCalledWith('srv1')
    expect(App.OpenServerLogs).toHaveBeenCalledWith('srv1')
  })

  it('draws neither button in a remote browser', () => {
    vi.mocked(ipc.isRemoteBrowser).mockReturnValue(true)
    render(<ServerDetail config={cfg} />)
    expect(screen.queryByRole('button', { name: 'Open folder' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open logs' })).toBeNull()
  })
})
