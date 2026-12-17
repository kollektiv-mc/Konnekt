import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import type { GridItem } from '../lib/grid'
import { useGridMotion } from './useGridMotion'

// jsdom lays nothing out and plays nothing: a slot is read from the item's
// own grid numbers, and `animate` is a stub that records what it was given.
const CELL = 100
const size = (key: 'x' | 'y' | 'w' | 'h') =>
  function (this: HTMLElement) {
    const item = this.closest<HTMLElement>('[data-grid-item]')
    return Number(item?.dataset[key] ?? 0) * CELL
  }

interface Played {
  on: HTMLElement
  frames: Keyframe[]
  finish: () => void
}
let played: Played[] = []

beforeEach(() => {
  played = []
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(size('x'))
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(size('y'))
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(size('w'))
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(size('h'))
  HTMLElement.prototype.animate = function (this: HTMLElement, frames) {
    let finish = () => {}
    const finished = new Promise<void>((resolve) => (finish = resolve))
    played.push({ on: this, frames: frames as Keyframe[], finish })
    return { cancel: vi.fn(), finished, playState: 'running' } as unknown as Animation
  }
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete (HTMLElement.prototype as { animate?: unknown }).animate
})

function Grid({ layout, active }: { layout: GridItem[]; active: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useGridMotion(ref, layout, active, null)
  return (
    <div ref={ref}>
      {layout.map((l) => (
        <div key={l.i} data-grid-item={l.i} data-x={l.x} data-y={l.y} data-w={l.w} data-h={l.h}>
          <div data-tile-block />
          <div data-tile-face />
        </div>
      ))}
    </div>
  )
}

const A: GridItem = { i: 'a', x: 0, y: 0, w: 2, h: 2 }
const B: GridItem = { i: 'b', x: 2, y: 0, w: 2, h: 2 }
const item = (id: string) => document.querySelector<HTMLElement>(`[data-grid-item="${id}"]`)!

describe('useGridMotion', () => {
  it('places the tiles at once outside arranging', () => {
    const { rerender } = render(<Grid layout={[A, B]} active={false} />)
    rerender(<Grid layout={[{ ...A, x: 4 }, B]} active={false} />)
    expect(played).toEqual([])
  })

  it('glides a tile that moved and leaves the others alone', () => {
    const { rerender } = render(<Grid layout={[A, B]} active />)
    rerender(<Grid layout={[{ ...A, y: 2 }, B]} active />)

    expect(played.map((p) => p.on)).toEqual([item('a')])
    expect(played[0].frames[0]).toEqual({ transform: 'translate(0px, -200px)' })
    expect(item('a').hasAttribute('data-gliding')).toBe(true)
    expect(item('b').hasAttribute('data-gliding')).toBe(false)
  })

  it('sizes the block and uncovers the face of a tile that grew', () => {
    const { rerender } = render(<Grid layout={[A]} active />)
    rerender(<Grid layout={[{ ...A, w: 3 }]} active />)

    const [block, face] = played
    expect(block.on.hasAttribute('data-tile-block')).toBe(true)
    expect(block.frames[0]).toEqual({ width: '200px', height: '200px' })
    expect(face.on.hasAttribute('data-tile-face')).toBe(true)
    expect(face.frames[0]).toEqual({ clipPath: 'inset(0 100px 0px 0)' })
  })

  it('fades in a tile that is new to the grid', () => {
    const { rerender } = render(<Grid layout={[A]} active />)
    rerender(<Grid layout={[A, B]} active />)
    expect(played.map((p) => [p.on, p.frames[0]])).toEqual([[item('b'), { opacity: 0 }]])
  })

  it('plays the change that ends arranging', () => {
    const { rerender } = render(<Grid layout={[A, B]} active />)
    rerender(<Grid layout={[{ ...A, y: 2 }, B]} active={false} />)
    expect(played).toHaveLength(1)
  })

  it('marks a tile as gliding until it has landed', async () => {
    const { rerender } = render(<Grid layout={[A]} active />)
    rerender(<Grid layout={[{ ...A, x: 4 }]} active />)
    expect(item('a').hasAttribute('data-gliding')).toBe(true)

    await act(async () => played[0].finish())
    expect(item('a').hasAttribute('data-gliding')).toBe(false)
  })
})
