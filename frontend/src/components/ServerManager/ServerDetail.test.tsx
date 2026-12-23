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

describe('ServerDetail paths', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(App.GetServerSummary).mockResolvedValue(null as never)
    vi.mocked(App.OpenServerFolder).mockResolvedValue()
    vi.mocked(App.OpenServerLogs).mockResolvedValue()
    vi.mocked(ipc.isRemoteBrowser).mockReturnValue(false)
  })

  it('opens the server folder and its logs for this server', () => {
    render(<ServerDetail config={cfg} />)
    fireEvent.click(screen.getByRole('button', { name: '/srv/smp' }))
    fireEvent.click(screen.getByRole('button', { name: 'logs/latest.log' }))
    expect(App.OpenServerFolder).toHaveBeenCalledWith('srv1')
    expect(App.OpenServerLogs).toHaveBeenCalledWith('srv1')
  })

  it('copies the path in a remote browser and has no log row', () => {
    vi.mocked(ipc.isRemoteBrowser).mockReturnValue(true)
    render(<ServerDetail config={cfg} />)
    expect(screen.getByRole('button', { name: 'Copy Path' })).toBeTruthy()
    expect(screen.queryByText('Log file')).toBeNull()
  })
})
