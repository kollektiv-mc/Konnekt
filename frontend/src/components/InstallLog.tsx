import { useEffect, useRef } from 'react'

interface Props {
  lines: string[]
  /** Tailwind max-height utility; the update dialog gives it more room. */
  maxHeight?: string
}

/**
 * The installer's output, following its own tail.
 *
 * Shared by the first-install modal and the loader update dialog, which render
 * the same `install:log` stream: the backend deliberately reuses that event for
 * an update so one view serves both (see `InstallerService.runInstaller`).
 */
export function InstallLog({ lines, maxHeight = 'max-h-40' }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  // scrollTop rather than scrollTo: the behaviour is identical for a jump to
  // the bottom, and scrollTo is not implemented in jsdom, so the smoother-
  // looking call makes the component impossible to render in a test.
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lines])

  if (lines.length === 0) return null

  return (
    <div ref={ref} className={`bg-canvas overflow-y-auto p-3 font-mono text-xs ${maxHeight}`}>
      {lines.map((line, i) => (
        <div key={i} className="text-text-secondary leading-[1.55] break-all">
          {line}
        </div>
      ))}
    </div>
  )
}
