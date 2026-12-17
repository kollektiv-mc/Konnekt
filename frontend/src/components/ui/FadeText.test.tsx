import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { FadeText } from './FadeText'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// jsdom has no layout: the text is wider than its box when the test says so.
const widths = (text: number, box: number) => {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(text)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(box)
}

describe('FadeText', () => {
  it('fades the end of text that does not fit', () => {
    widths(300, 100)
    render(<FadeText>long value</FadeText>)
    expect(screen.getByText('long value').parentElement!.className).toContain('fade-end')
  })

  it('draws no fade for text that fits', () => {
    widths(80, 100)
    render(<FadeText>short</FadeText>)
    const cls = screen.getByText('short').parentElement!.className
    expect(cls).not.toContain('fade-end')
    expect(cls).not.toContain('fade-start')
  })

  it('scrolls to the rest on hover, fading the start instead', () => {
    widths(300, 100)
    render(<FadeText>long value</FadeText>)
    const box = screen.getByText('long value').parentElement!

    fireEvent.mouseEnter(box)
    expect(box.className).toContain('fade-start')
    expect(screen.getByText('long value').style.transform).toBe('translateX(-200px)')

    fireEvent.mouseLeave(box)
    expect(box.className).toContain('fade-end')
  })

  it('copies its value on click and says so', async () => {
    const writeText = vi.fn(async () => {})
    Object.assign(navigator, { clipboard: { writeText } })
    render(
      <FadeText copy="192.168.1.5" copyLabel="Copy IP">
        192.168.1.5
      </FadeText>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Copy IP' }))

    expect(writeText).toHaveBeenCalledWith('192.168.1.5')
    await waitFor(() => expect(screen.getByText('Copied')).toBeTruthy())
  })

  it('is not a button without a value to copy', () => {
    render(<FadeText>plain</FadeText>)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
