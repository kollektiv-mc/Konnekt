import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import * as App from '../../../wailsjs/go/main/App'
import type { models } from '../../../wailsjs/go/models'
import type { TileShape } from '../../lib/tileShape'
import { useServerStore } from '../../stores/useServerStore'
import { TileShapeContext } from '../TileWrapper/useTileShape'
import { BackupsFace } from './BackupsFace'

vi.mock('../../../wailsjs/go/main/App')
vi.mock('../../../wailsjs/runtime/runtime')

// jsdom has no layout, and FillList draws as many rows as its measured height holds.
vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)

const GIB = 1024 ** 3
const NOW = Date.now()

function backup(over: Partial<models.Backup>): models.Backup {
  return {
    filename: '00001_a.zip',
    createdAt: NOW - 3_600_000,
    sizeBytes: 101 * GIB,
    displayName: '',
    tags: [],
    kind: 'server',
    ...over,
  } as models.Backup
}

beforeEach(() => {
  useServerStore.setState({ status: { ...useServerStore.getState().status, running: false } })
  vi.mocked(App.ListBackups).mockResolvedValue([
    backup({ filename: '48213_a.zip' }),
    backup({ filename: '47908_a.zip', createdAt: NOW - 13 * 3_600_000, sizeBytes: 100 * GIB }),
    backup({ filename: '00030_a.zip', kind: 'world', world: 'Creative', displayName: 'Plot' }),
  ])
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderFace(shape: TileShape) {
  return render(
    <TileShapeContext.Provider value={shape}>
      <BackupsFace serverId="s1" />
    </TileShapeContext.Provider>,
  )
}

describe('BackupsFace', () => {
  it('leads a Strip with the last backup and its size', async () => {
    renderFace('strip')
    // Digits splits a figure at its numbers, so read the label's neighbour.
    const last = (await screen.findByText('Last backup')).parentElement
    expect(last?.textContent).toBe('1 h agoLast backup')
    expect(screen.getByText('Size').parentElement?.textContent).toBe('101 GBSize')
  })

  it('lists server backups on a Card, without the world ones', async () => {
    renderFace('card')
    expect(await screen.findByText('48213')).toBeTruthy()
    expect(screen.getByText('47908')).toBeTruthy()
    expect(screen.queryByText('Plot')).toBeNull()
  })

  it('draws the growth chart beside the list on a Wide tile', async () => {
    renderFace('wide')
    await screen.findByText('48213')
    expect(screen.getByRole('img', { name: /Backup size/ })).toBeTruthy()
  })

  it('backs up in place when the server is stopped', async () => {
    renderFace('card')
    fireEvent.click(await screen.findByRole('button', { name: 'Back up now' }))
    await waitFor(() => expect(App.CreateBackup).toHaveBeenCalledWith('s1'))
  })

  it('asks first when the server is running', async () => {
    useServerStore.setState({ status: { ...useServerStore.getState().status, running: true } })
    renderFace('card')
    fireEvent.click(await screen.findByRole('button', { name: 'Back up now' }))
    expect(screen.getByRole('dialog', { name: 'Server is running' })).toBeTruthy()
    expect(App.CreateBackup).not.toHaveBeenCalled()
  })

  it('says so when there are no backups', async () => {
    vi.mocked(App.ListBackups).mockResolvedValue([])
    renderFace('card')
    expect(await screen.findByText('No backups yet')).toBeTruthy()
  })
})
