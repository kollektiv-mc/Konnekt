import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { TileFallback, TileMeta, TilePanel } from './index'
import { useTileShape } from './useTileShape'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

function setup(editing = false, children: React.ReactNode = <p>face</p>, blank = false) {
  const handlers = {
    onOpen: vi.fn(),
    onRemove: vi.fn(),
    onEditLayout: vi.fn(),
    onMoveStart: vi.fn(),
    onResizeStart: vi.fn(),
  }
  render(
    <TilePanel
      id="console"
      label="Console"
      editing={editing}
      blank={blank}
      covered={false}
      lifted={false}
      {...handlers}
    >
      {children}
    </TilePanel>,
  )
  return handlers
}

describe('TilePanel', () => {
  it('shows the label as a heading with the face under it', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Console' })).toBeTruthy()
    expect(screen.getByText('face')).toBeTruthy()
  })

  it('opens the tile on a click of the header', () => {
    const h = setup()
    fireEvent.click(screen.getByRole('heading', { name: 'Console' }).parentElement!)
    expect(h.onOpen).toHaveBeenCalledWith('console')
  })

  it('opens the tile once from the label button', () => {
    const h = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Console' }))
    expect(h.onOpen).toHaveBeenCalledTimes(1)
  })

  it('shows no editing marks outside layout editing', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Remove Console' })).toBeNull()
    expect(screen.queryByRole('separator', { name: 'Resize Console' })).toBeNull()
  })

  it('is its block alone while a server is being added', () => {
    setup(true, <p>face</p>, true)
    const heading = screen.getByRole('heading', { name: 'Console' })
    expect(heading.closest('[inert]')).not.toBeNull()
    expect(heading.parentElement!.className).toContain('opacity-0')
    expect(screen.getByText('face').parentElement!.className).toContain('opacity-0')
    // Layout editing's marks would draw on the blank block.
    expect(screen.queryByRole('button', { name: 'Remove Console' })).toBeNull()
  })

  describe('while editing', () => {
    it('starts a move from the header instead of opening', () => {
      const h = setup(true)
      const header = screen.getByRole('heading', { name: 'Console' }).parentElement!
      fireEvent.mouseDown(header)
      fireEvent.click(header)
      expect(h.onMoveStart).toHaveBeenCalledWith('console', expect.anything())
      expect(h.onOpen).not.toHaveBeenCalled()
    })

    it('removes the tile without starting a move', () => {
      const h = setup(true)
      const remove = screen.getByRole('button', { name: 'Remove Console' })
      fireEvent.mouseDown(remove)
      fireEvent.click(remove)
      expect(h.onRemove).toHaveBeenCalledWith('console')
      expect(h.onMoveStart).not.toHaveBeenCalled()
    })

    it('starts a resize from the corner', () => {
      const h = setup(true)
      fireEvent.mouseDown(screen.getByRole('separator', { name: 'Resize Console' }))
      expect(h.onResizeStart).toHaveBeenCalledWith('console', expect.anything())
    })
  })

  describe('context menu', () => {
    const open = (editing: boolean) => {
      const h = setup(editing)
      fireEvent.contextMenu(screen.getByRole('heading', { name: 'Console' }))
      return h
    }

    it('offers Open, Edit layout and Remove', () => {
      open(false)
      const items = screen.getAllByRole('menuitem').map((e) => e.textContent)
      expect(items).toEqual(['Open', 'Edit layout', 'Remove'])
    })

    it('leaves out Edit layout while editing', () => {
      open(true)
      const items = screen.getAllByRole('menuitem').map((e) => e.textContent)
      expect(items).toEqual(['Open', 'Remove'])
    })

    it('runs the chosen item', () => {
      const h = open(false)
      fireEvent.click(screen.getByRole('menuitem', { name: 'Edit layout' }))
      expect(h.onEditLayout).toHaveBeenCalled()
    })
  })

  it('shows a face line from TileMeta in the header', () => {
    setup(false, <TileMeta>5 of 20</TileMeta>)
    const header = screen.getByRole('heading', { name: 'Console' }).parentElement!
    expect(within(header).getByText('5 of 20')).toBeTruthy()
  })

  it('shows nothing for TileMeta outside a tile', () => {
    render(<TileMeta>5 of 20</TileMeta>)
    expect(screen.queryByText('5 of 20')).toBeNull()
  })

  describe('the shape given to the face', () => {
    function Shape() {
      return <p>{`shape ${useTileShape()}`}</p>
    }
    // jsdom has no layout: the tile is as big as the test says.
    const sized = (w: number, h: number) => {
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(w)
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(h)
    }
    afterEach(() => vi.restoreAllMocks())

    it.each([
      [500, 150, 'strip'],
      [250, 300, 'column'],
      [500, 300, 'card'],
      [500, 500, 'tall'],
      [800, 300, 'wide'],
    ])('measures %i by %i as %s', (w, h, shape) => {
      sized(w, h)
      setup(false, <Shape />)
      expect(screen.getByText(`shape ${shape}`)).toBeTruthy()
    })
  })

  describe('a face that throws', () => {
    function Broken({ ok }: { ok: boolean }) {
      if (!ok) throw new Error('boom')
      return <p>recovered</p>
    }

    it('shows the fallback with the error, and the header stays', () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      setup(false, <Broken ok={false} />)
      expect(screen.getByText('This tile could not be shown')).toBeTruthy()
      expect(screen.getByText('boom')).toBeTruthy()
      expect(screen.getByRole('heading', { name: 'Console' })).toBeTruthy()
      vi.restoreAllMocks()
    })
  })
})

describe('TileFallback', () => {
  it('retries on Retry', () => {
    const onRetry = vi.fn()
    render(<TileFallback error={new Error('boom')} onRetry={onRetry} />)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalled()
  })
})
