import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

/** Reading speed of the hover scroll, and its shortest run. */
const PX_PER_SECOND = 90
const MIN_MS = 300
const COPIED_MS = 1200

interface FadeTextProps {
  children: ReactNode
  className?: string
  /** Set to make a click copy this text. */
  copy?: string
  copyLabel?: string
}

/**
 * One line that never wraps and never ends in dots. Text too long for its box
 * fades out at the end; hovering scrolls it to show the rest, fading the start
 * instead. With `copy` a click puts the value on the clipboard.
 *
 * The fade is a mask whose two widths are registered custom properties
 * (`--fade-l`, `--fade-r` in style.css), so they transition with the scroll
 * rather than switching.
 */
export function FadeText({ children, className = '', copy, copyLabel }: FadeTextProps) {
  const box = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLSpanElement>(null)
  const [overflow, setOverflow] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [copied, setCopied] = useState(false)

  useLayoutEffect(() => {
    const el = box.current
    const text = inner.current
    if (!el || !text) return
    const measure = () => setOverflow(Math.max(0, Math.ceil(text.scrollWidth - el.clientWidth)))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    ro.observe(text)
    return () => ro.disconnect()
  }, [children])

  const onCopy = useCallback(() => {
    if (!copy) return
    navigator.clipboard
      ?.writeText(copy)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), COPIED_MS)
      })
      .catch(() => {})
  }, [copy])

  const scrolled = hovered && overflow > 0
  const ms = Math.max(MIN_MS, (overflow / PX_PER_SECOND) * 1000)
  const body = (
    <span
      ref={box}
      className={`fade-text block overflow-hidden whitespace-nowrap ${overflow > 0 ? (scrolled ? 'fade-start' : 'fade-end') : ''}`}
      // eslint-disable-next-line no-restricted-syntax -- duration follows the measured overflow
      style={{ transitionDuration: `${ms}ms` }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span
        ref={inner}
        className="inline-block transition-transform ease-linear"
        // eslint-disable-next-line no-restricted-syntax -- offset and duration follow the measured overflow
        style={{
          transform: scrolled ? `translateX(${-overflow}px)` : 'none',
          transitionDuration: `${ms}ms`,
        }}
      >
        {copied ? 'Copied' : children}
      </span>
    </span>
  )

  if (!copy) return <span className={`block min-w-0 ${className}`}>{body}</span>
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={copyLabel ?? 'Copy'}
      className={`block w-full min-w-0 cursor-copy bg-transparent p-0 text-left text-inherit ${className}`}
    >
      {body}
    </button>
  )
}
