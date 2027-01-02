import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import * as App from '../../wailsjs/go/main/App'
import { useNotificationsStore } from '../stores/useNotificationsStore'
import { EulaModal } from './EulaModal'
import { declaredLayer } from '../lib/layers'

vi.mock('../../wailsjs/go/main/App')
vi.mock('../../wailsjs/runtime/runtime', () => ({ BrowserOpenURL: vi.fn() }))

afterEach(cleanup)

// The bug behind #256: this prompt is raised by the server:eula-required event,
// not by a click, so it can open while the server manager or Settings is up.
// All three sat on z-modal and App renders this one first, so it lost the tie
// on document order and the server appeared to refuse to start with no prompt.
// By the scale's own rule, what opens on top of a modal is a dialog.
describe('EulaModal', () => {
  it('opens on the dialog layer, above the modals it can interrupt', () => {
    render(<EulaModal serverId="srv1" onClose={() => {}} />)
    const overlay = screen.getByRole('dialog', { name: 'EULA required' }).parentElement
    expect(overlay).not.toBeNull()
    expect(declaredLayer(overlay?.className ?? '')).toBe('dialog')
  })

  // The first run has no port to check yet, so this start is the first that
  // another server's port can refuse.
  it('says why the server did not start', async () => {
    useNotificationsStore.setState({ toasts: [] })
    vi.mocked(App.StartServer).mockRejectedValue('server-port 25565 is in use')
    const onClose = vi.fn()
    render(<EulaModal serverId="srv1" onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Accept & restart' }))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(useNotificationsStore.getState().toasts).toMatchObject([
      { title: 'Server not started: srv1', text: 'server-port 25565 is in use' },
    ])
  })
})
