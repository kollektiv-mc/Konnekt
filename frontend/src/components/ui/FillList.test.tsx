import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { FillList } from './FillList'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const ITEMS = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))

// jsdom has no layout: the list's height is whatever the test says it is.
const heightIs = (px: number) =>
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(px)

const list = () => (
  <FillList items={ITEMS} rowHeight={20} gap={4} keyOf={(i) => i.id}>
    {(i) => <span>{`row ${i.id}`}</span>}
  </FillList>
)

describe('FillList', () => {
  it('shows every item when they fit, with no count', () => {
    heightIs(5 * 20 + 4 * 4)
    render(list())
    expect(screen.getAllByText(/^row /)).toHaveLength(5)
    expect(screen.queryByText(/more$/)).toBeNull()
  })

  it('gives the last row to "N more" when items do not fit', () => {
    heightIs(3 * 20 + 2 * 4)
    render(list())
    expect(screen.getAllByText(/^row /)).toHaveLength(2)
    expect(screen.getByText('3 more')).toBeTruthy()
  })

  it('stretches the rows of a full list only', () => {
    heightIs(3 * 20 + 2 * 4 + 10)
    const full = render(list())
    expect(screen.getByText('row a').parentElement?.className).toContain('flex-1')
    full.unmount()

    heightIs(400)
    render(list())
    expect(screen.getByText('row a').parentElement?.style.height).toBe('20px')
  })

  it('shows nothing, not even a count, when no row fits', () => {
    heightIs(10)
    render(list())
    expect(screen.queryByText(/^row /)).toBeNull()
    expect(screen.queryByText(/more$/)).toBeNull()
  })

  it('draws no row before it has been measured', () => {
    heightIs(0)
    render(list())
    expect(screen.queryByText(/^row /)).toBeNull()
  })
})
