import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import type { AuthenticatorSetup } from '../../stores/useRemoteStore'
import { AuthenticatorSection } from './AuthenticatorSection'

afterEach(cleanup)

const SETUP = {
  uri: 'otpauth://totp/Konnekt?secret=JBSWY3DPEHPK3PXP&issuer=Konnekt',
  secret: 'JBSWY3DPEHPK3PXP',
} as AuthenticatorSetup

const GROUPED = 'JBSW Y3DP EHPK 3PXP'

const onBegin = vi.fn()
const onConfirm = vi.fn()
const onStepUp = vi.fn()
const onRemove = vi.fn()

const renderSection = (over: { enrolled?: boolean; stepUp?: boolean } = {}) =>
  render(
    <AuthenticatorSection
      enrolled={false}
      stepUp={false}
      disabled={false}
      onBegin={onBegin}
      onConfirm={onConfirm}
      onStepUp={onStepUp}
      onRemove={onRemove}
      {...over}
    />,
  )

const code = () => screen.getByLabelText('Code from the app') as HTMLInputElement

const begin = async () => {
  fireEvent.click(screen.getByText('Set up'))
  await screen.findByRole('img', { name: 'QR code for the authenticator' })
}

describe('AuthenticatorSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    onBegin.mockResolvedValue(SETUP)
    onConfirm.mockResolvedValue(undefined)
  })

  it('shows the QR code and the key in groups of four after Set up', async () => {
    renderSection()
    await begin()
    expect(screen.getByText(GROUPED)).toBeTruthy()
    const qr = screen.getByRole('img', { name: 'QR code for the authenticator' })
    expect(qr.querySelector('path')?.getAttribute('d')?.length).toBeGreaterThan(100)
    expect(code().maxLength).toBe(6)
    expect(code().autocomplete).toBe('one-time-code')
  })

  it('stays on Set up when the backend refuses to begin', async () => {
    onBegin.mockResolvedValue(null)
    renderSection()
    fireEvent.click(screen.getByText('Set up'))
    await waitFor(() => expect(onBegin).toHaveBeenCalled())
    expect(screen.getByText('Set up')).toBeTruthy()
  })

  it('shows a wrong code and keeps the field', async () => {
    onConfirm.mockRejectedValue(new Error('wrong password or code'))
    renderSection()
    await begin()
    fireEvent.change(code(), { target: { value: '123456' } })
    fireEvent.click(screen.getByText('Confirm'))
    expect((await screen.findByRole('alert')).textContent).toBe('wrong password or code')
    expect(code().value).toBe('123456')
    expect(onConfirm).toHaveBeenCalledWith('123456')
  })

  it('leaves the form after a right code', async () => {
    renderSection()
    await begin()
    fireEvent.change(code(), { target: { value: '654321' } })
    fireEvent.click(screen.getByText('Confirm'))
    await waitFor(() => expect(screen.queryByLabelText('Code from the app')).toBeNull())
    expect(screen.queryByText(GROUPED)).toBeNull()
  })

  it('needs six digits to confirm', async () => {
    renderSection()
    await begin()
    fireEvent.change(code(), { target: { value: '12a45' } })
    expect(code().value).toBe('1245')
    expect((screen.getByText('Confirm') as HTMLButtonElement).disabled).toBe(true)
  })

  it('drops the key on Cancel', async () => {
    renderSection()
    await begin()
    fireEvent.click(screen.getByText('Cancel'))
    expect(screen.queryByText(GROUPED)).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('Set up')).toBeTruthy()
  })

  it('shows the switch and Remove once enrolled', () => {
    renderSection({ enrolled: true, stepUp: true })
    expect(screen.queryByText('Set up')).toBeNull()
    const sw = screen.getByRole('switch', { name: 'Approve by code' })
    expect(sw.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByText('Remove'))
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it('shows the switch off and turns it on through onStepUp', () => {
    renderSection({ enrolled: true, stepUp: false })
    const sw = screen.getByRole('switch', { name: 'Approve by code' })
    expect(sw.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(sw)
    expect(onStepUp).toHaveBeenCalledWith(true)
  })
})
