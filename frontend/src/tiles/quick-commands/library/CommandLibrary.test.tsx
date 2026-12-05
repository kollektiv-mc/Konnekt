import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import * as App from '../../../../wailsjs/go/main/App'
import { models } from '../../../../wailsjs/go/models'
import { useCommandsStore } from '../../../stores/useCommandsStore'
import { CommandLibrary } from './CommandLibrary'

vi.mock('../../../../wailsjs/go/main/App')

afterEach(cleanup)

const button = (over: Record<string, unknown> = {}) => ({
  id: '1',
  label: 'Kit',
  kind: 'cmd',
  value: 'give @p stone',
  ...over,
})

const linkOf = (over: Record<string, unknown> = {}) => ({
  source: 'kommands',
  id: 'k1',
  revision: 3,
  status: 'ok',
  ...over,
})

async function mount(items: unknown[], status?: Record<string, unknown>, saved: unknown[] = []) {
  vi.mocked(App.GetCommandButtons).mockResolvedValue(
    models.CommandButtonSet.createFrom({ seeded: true, items }),
  )
  vi.mocked(App.RefreshKommands).mockResolvedValue(
    models.KommandsStatus.createFrom({ installed: false, ...status }),
  )
  vi.mocked(App.GetKommandsCommands).mockResolvedValue(
    saved.map((sc) => models.KommandsSavedCommand.createFrom(sc)),
  )
  render(<CommandLibrary serverId="srv1" />)
  await screen.findByText('Commands')
  await waitFor(() => expect(useCommandsStore.getState().hydrated).toBe(true))
}

beforeEach(() => {
  vi.clearAllMocks()
  useCommandsStore.setState({
    items: [],
    kommands: null,
    saved: [],
    hydrated: false,
    loading: false,
    error: null,
  })
  ;(window as unknown as { go?: unknown }).go = {}
  vi.mocked(App.SaveCommandButtons).mockResolvedValue(undefined)
})

describe('CommandLibrary link states', () => {
  it('shows an applied Kommands update until it is acknowledged', async () => {
    await mount([button({ link: linkOf({ status: 'changed' }) })])
    // On the cell and in the inspector.
    expect(screen.getAllByText('Updated').length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    await waitFor(() => expect(useCommandsStore.getState().items[0].link?.status).toBe('ok'))
    // The applied value survives acknowledgement; only the note clears.
    expect(useCommandsStore.getState().items[0].value).toBe('give @p stone')
  })

  it("keeps a command Kommands unlinked, and lets it become the server's own", async () => {
    await mount([button({ link: linkOf({ status: 'broken' }) })])
    expect(screen.getAllByText('Unlinked').length).toBeGreaterThan(0)
    // Nothing is removed because another application tidied up.
    expect(useCommandsStore.getState().items).toHaveLength(1)
    // Still not editable: it is Kommands' text until the user claims it.
    expect(screen.queryByLabelText('Command')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Keep as own' }))
    await waitFor(() => expect(useCommandsStore.getState().items[0].link).toBeUndefined())
    expect(useCommandsStore.getState().items).toHaveLength(1)
    expect(screen.getByLabelText('Command')).toBeTruthy()
  })

  it('shows a linked command as text and offers a copy instead of an edit', async () => {
    await mount([button({ link: linkOf() })])

    // An edit here would be undone by the next sync; the command can still be
    // removed, since the user added it and nothing brings it back.
    expect(screen.queryByLabelText('Command')).toBeNull()
    expect(screen.queryByLabelText('Name')).toBeNull()
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy()
    expect(screen.getByText('give @p stone')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Make a copy' }))
    await waitFor(() => expect(useCommandsStore.getState().items).toHaveLength(2))
    const [original, copy] = useCommandsStore.getState().items
    // The original still follows its source; the copy is this server's own.
    expect(original.link?.id).toBe('k1')
    expect(copy.link).toBeUndefined()
    expect(copy.value).toBe('give @p stone')
    expect(copy.id).not.toBe(original.id)
  })
})

describe('CommandLibrary editing', () => {
  it('counts unsaved changes and saves them with one button', async () => {
    await mount([button()])
    expect(screen.queryByText(/unsaved/)).toBeNull()

    fireEvent.change(screen.getByLabelText('Command'), { target: { value: 'give @p diamond' } })
    expect(screen.getByText('1 unsaved change')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Gem' } })
    expect(screen.getByText('2 unsaved changes')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(useCommandsStore.getState().items[0].value).toBe('give @p diamond'))
    expect(useCommandsStore.getState().items[0].label).toBe('Gem')
    expect(screen.queryByText(/unsaved/)).toBeNull()
  })

  it('keeps a draft when another command is selected and back', async () => {
    await mount([button(), button({ id: '2', label: 'Other', value: 'say hi' })])
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kit 2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Other' }))
    fireEvent.click(screen.getByRole('button', { name: 'Kit' }))
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Kit 2')
  })

  it('does not save an empty command', async () => {
    await mount([button()])
    fireEvent.change(screen.getByLabelText('Command'), { target: { value: '  ' } })
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('CommandLibrary sections', () => {
  it('groups server, own and Kommands commands', async () => {
    await mount([
      button({ id: 's', label: 'Start', kind: 'lifecycle', value: 'start' }),
      button({ id: 'c', label: 'Kit' }),
      button({ id: 'k', label: 'Theirs', link: linkOf() }),
    ])
    // The heading and the inspector's subtitle for the selected Start.
    expect(screen.getAllByText('Server')).toHaveLength(2)
    expect(screen.getAllByText('Commands').length).toBeGreaterThan(0)
    // The heading and the top row's button.
    expect(screen.getAllByText('From Kommands')).toHaveLength(2)
  })
})

describe('CommandLibrary reordering', () => {
  const two = [
    button({ id: 'a', label: 'Alpha', value: 'say a' }),
    button({ id: 'b', label: 'Beta', value: 'say b' }),
  ]

  it('moves a command with Alt and an arrow key', async () => {
    await mount(two)
    fireEvent.keyDown(screen.getByRole('button', { name: 'Alpha' }), {
      key: 'ArrowRight',
      altKey: true,
    })
    await waitFor(() =>
      expect(useCommandsStore.getState().items.map((it) => it.id)).toEqual(['b', 'a']),
    )
    const saved = vi.mocked(App.SaveCommandButtons).mock.lastCall?.[0]
    expect(saved?.map((it) => it.id)).toEqual(['b', 'a'])
  })

  it('does not move past either end', async () => {
    await mount(two)
    const key = { altKey: true }
    fireEvent.keyDown(screen.getByRole('button', { name: 'Alpha' }), { key: 'ArrowLeft', ...key })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Beta' }), { key: 'ArrowRight', ...key })
    expect(App.SaveCommandButtons).not.toHaveBeenCalled()
  })

  it('is off while the list is searched', async () => {
    await mount(two)
    fireEvent.change(screen.getByLabelText('Search commands'), { target: { value: 'alp' } })
    expect(screen.queryByRole('button', { name: 'Beta' })).toBeNull()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Alpha' }), {
      key: 'ArrowRight',
      altKey: true,
    })
    expect(App.SaveCommandButtons).not.toHaveBeenCalled()
  })
})

describe('CommandLibrary From Kommands dialog', () => {
  const theirs = { id: 'k9', revision: 5, label: 'Theirs', command: 'say theirs', updatedAt: 0 }
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'From Kommands' }))

  it('says nothing is linked yet, with no error styling', async () => {
    // Not having Kommands is the state essentially every user is in.
    await mount([button()])
    open()
    expect(screen.getByText(/Nothing linked yet/i)).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('names the version when the file is newer than this build understands', async () => {
    await mount([button()], { installed: true, unsupported: true, version: 2 })
    open()
    expect(screen.getByText(/newer format \(version 2\)/i)).toBeTruthy()
  })

  it('adds a linked command as a new button, once', async () => {
    await mount([button()], { installed: true, savedCount: 1 }, [theirs])
    open()

    fireEvent.click(screen.getByRole('button', { name: 'Add Theirs' }))
    await waitFor(() => expect(useCommandsStore.getState().items).toHaveLength(2))
    const [kit, added] = useCommandsStore.getState().items
    expect(kit.value).toBe('give @p stone')
    expect(added.value).toBe('say theirs')
    expect(added.link).toEqual({ source: 'kommands', id: 'k9', revision: 5, status: 'ok' })

    const done = screen.getByRole('button', { name: 'Theirs is added' }) as HTMLButtonElement
    expect(done.disabled).toBe(true)
  })
})

describe('CommandLibrary add dialog', () => {
  it('adds a typed command and selects it', async () => {
    await mount([button()])
    fireEvent.click(screen.getByRole('button', { name: 'Add command' }))
    fireEvent.change(screen.getAllByLabelText('Command').at(-1) as HTMLElement, {
      target: { value: 'say hi' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(useCommandsStore.getState().items).toHaveLength(2))
    expect(useCommandsStore.getState().items[1].value).toBe('say hi')
  })
})
