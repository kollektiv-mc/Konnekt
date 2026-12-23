import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { useUiStore } from '../../stores/useUiStore'
import { DetailPane } from './DetailPane'

const phone = vi.hoisted(() => ({ on: false }))
vi.mock('../../hooks/useIsPhone', () => ({ useIsPhone: () => phone.on }))

afterEach(() => {
  cleanup()
  phone.on = false
  useUiStore.setState({ innerPage: null })
})

describe('DetailPane', () => {
  it('is a plain column on a wide window', () => {
    render(
      <DetailPane detail={{ open: true, label: 'Overworld', onBack: vi.fn() }}>
        <span>detail</span>
      </DetailPane>,
    )
    expect(screen.getByText('detail')).toBeTruthy()
    expect(useUiStore.getState().innerPage).toBeNull()
  })

  it('gives the top bar its label and Back on a phone', () => {
    phone.on = true
    const onBack = vi.fn()
    const { unmount } = render(
      <DetailPane detail={{ open: true, label: 'Overworld', onBack }}>
        <span>detail</span>
      </DetailPane>,
    )
    const page = useUiStore.getState().innerPage
    expect(page?.label).toBe('Overworld')
    page?.close()
    expect(onBack).toHaveBeenCalledOnce()
    unmount()
    expect(useUiStore.getState().innerPage).toBeNull()
  })

  it('stays out of the bar and inert while closed on a phone', () => {
    phone.on = true
    const { container } = render(
      <DetailPane detail={{ open: false, label: 'Overworld', onBack: vi.fn() }}>
        <span>detail</span>
      </DetailPane>,
    )
    expect(useUiStore.getState().innerPage).toBeNull()
    expect(container.firstElementChild?.hasAttribute('inert')).toBe(true)
  })
})
