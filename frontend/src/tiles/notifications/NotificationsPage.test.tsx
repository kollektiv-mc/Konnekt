import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { useNotificationsStore } from '../../stores/useNotificationsStore'
import { NotificationsPage } from './NotificationsPage'

afterEach(cleanup)

beforeEach(() => {
  const s = useNotificationsStore.getState()
  s.clear()
  s.push('join', 'frogipogi joined the game')
  s.push('crash', 'Server stopped unexpectedly')
  s.push('warn', 'TPS dropped to 13.4')
})

describe('NotificationsPage', () => {
  it('lists the newest first', () => {
    render(<NotificationsPage />)
    const rows = screen.getAllByText(/joined|stopped|TPS/).map((r) => r.textContent)
    expect(rows[0]).toBe('TPS dropped to 13.4')
  })

  it('counts a crash under Errors', () => {
    render(<NotificationsPage />)
    fireEvent.click(screen.getByRole('tab', { name: 'Errors' }))
    expect(screen.getByText('Server stopped unexpectedly')).toBeTruthy()
    expect(screen.queryByText('TPS dropped to 13.4')).toBeNull()
  })

  it('clears every entry', () => {
    render(<NotificationsPage />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(screen.getByText('No notifications yet')).toBeTruthy()
  })
})
