import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { StartServer, StopServer } from '../../../wailsjs/go/main/App'
import { WorldDetail } from './WorldDetail'
import type { WorldSystem } from './useWorlds'
import type { WorldBackup } from './useWorldBackups'
import { isRemoteBrowser } from '../../lib/ipc'
import { useServerStore } from '../../stores/useServerStore'

vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../lib/ipc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/ipc')>()),
  isRemoteBrowser: vi.fn(() => false),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.mocked(isRemoteBrowser).mockReturnValue(false)
  useServerStore.getState().reset()
})

const world = (active: boolean): WorldSystem =>
  ({
    name: 'world',
    active,
    totalSize: 100,
    modified: 0,
    dimensions: [{ kind: 'overworld', path: '', size: 100, modified: 0 }],
    meta: { found: true, gameMode: 'creative', version: '1.21.1', seed: '7', lastPlayed: 0 },
  }) as unknown as WorldSystem

const backup = (filename: string, world: string, displayName = ''): WorldBackup =>
  ({
    filename,
    createdAt: Date.UTC(2026, 0, 1),
    sizeBytes: 2048,
    displayName,
    tags: [],
    kind: 'world',
    world,
  }) as WorldBackup

interface Handlers {
  restore?: () => Promise<void>
  remove?: () => Promise<void>
  rename?: (old: string, next: string) => Promise<void>
  setActive?: (name: string) => Promise<void>
}

const renderDetail = (active = true, backups: WorldBackup[] = [], h: Handlers = {}) =>
  render(
    <WorldDetail
      world={world(active)}
      onSetActive={h.setActive ?? (async () => {})}
      onDelete={async () => {}}
      onRename={h.rename ?? (async () => {})}
      onDuplicate={async () => {}}
      onOpenFolder={async () => {}}
      onBackup={async () => {}}
      backups={backups}
      onRestoreBackup={h.restore ?? (async () => {})}
      onDeleteBackup={h.remove ?? (async () => {})}
      onRefresh={() => {}}
    />,
  )

const run = () =>
  useServerStore.setState({ status: { ...useServerStore.getState().status, running: true } })

describe('WorldDetail actions', () => {
  it('offers open folder on the desktop only', () => {
    renderDetail()
    expect(screen.getByRole('button', { name: 'Open folder' })).toBeTruthy()
    cleanup()
    vi.mocked(isRemoteBrowser).mockReturnValue(true)
    renderDetail()
    expect(screen.queryByRole('button', { name: 'Open folder' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeTruthy()
  })

  it('offers set active and delete for an inactive world only', () => {
    renderDetail(true)
    expect(screen.queryByRole('button', { name: 'Set active' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    cleanup()
    renderDetail(false)
    expect(screen.getByRole('button', { name: 'Set active' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy()
  })

  it('renames through a dialog', async () => {
    const rename = vi.fn(async () => {})
    renderDetail(true, [], { rename })
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    fireEvent.change(screen.getByLabelText('New name'), { target: { value: 'next' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Rename' })[1])
    await waitFor(() => expect(rename).toHaveBeenCalledWith('world', 'next'))
  })

  it('does not rename while the server runs', () => {
    run()
    renderDetail()
    expect((screen.getByRole('button', { name: 'Rename' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
  })

  it('switches without asking when the server is off', async () => {
    const setActive = vi.fn(async () => {})
    renderDetail(false, [], { setActive })
    fireEvent.click(screen.getByRole('button', { name: 'Set active' }))
    await waitFor(() => expect(setActive).toHaveBeenCalledWith('world'))
    expect(StopServer).not.toHaveBeenCalled()
  })

  it('stops, switches and restarts a running server', async () => {
    run()
    const setActive = vi.fn(async () => {})
    renderDetail(false, [], { setActive })
    fireEvent.click(screen.getByRole('button', { name: 'Set active' }))
    expect(setActive).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Switch and restart' }))
    await waitFor(() => expect(StartServer).toHaveBeenCalled())
    expect(StopServer).toHaveBeenCalled()
    expect(setActive).toHaveBeenCalledWith('world')
  })
})

describe('WorldDetail backups', () => {
  const four = [
    backup('1.zip', 'world', 'Before the update'),
    backup('2.zip', 'world'),
    backup('3.zip', 'world'),
    backup('4.zip', 'world'),
    backup('other.zip', 'Nether'),
  ]

  it('says so when the world has no backups', () => {
    renderDetail(true, [backup('other.zip', 'Nether')])
    expect(screen.getByText('No backups yet')).toBeTruthy()
  })

  it('lists three of the world backups under a count of all', () => {
    renderDetail(true, four)
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(3)
    expect(screen.getByText('Before the update')).toBeTruthy()
    expect(screen.getByText('4')).toBeTruthy()
  })

  it('asks before restoring, then calls the handler with the filename', async () => {
    const restore = vi.fn(async () => {})
    renderDetail(true, four, { restore })
    fireEvent.click(screen.getAllByRole('button', { name: 'Restore' })[0])
    expect(restore).not.toHaveBeenCalled()
    expect(screen.getByText('The current world is replaced with this backup.')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Restore' }).at(-1) as HTMLElement)
    await waitFor(() => expect(restore).toHaveBeenCalledWith('1.zip'))
  })

  it('cancelling the confirm calls nothing', () => {
    const remove = vi.fn(async () => {})
    renderDetail(true, four, { remove })
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(remove).not.toHaveBeenCalled()
  })

  it('disables restore while the server is running', () => {
    run()
    renderDetail(true, four)
    for (const b of screen.getAllByRole('button', { name: 'Restore' })) {
      expect((b as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('shows the error when a restore is refused', async () => {
    const restore = vi.fn(async () => {
      throw new Error('stop the server before restoring a backup')
    })
    renderDetail(true, four, { restore })
    fireEvent.click(screen.getAllByRole('button', { name: 'Restore' })[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Restore' }).at(-1) as HTMLElement)
    expect(await screen.findByText(/stop the server before restoring a backup/)).toBeTruthy()
  })
})
