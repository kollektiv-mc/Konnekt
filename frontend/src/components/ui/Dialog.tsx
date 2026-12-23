import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePageFade } from '../../hooks/usePageFade'

const WIDTHS = { sm: 'w-[400px]', md: 'w-[560px]', lg: 'w-[880px]' } as const

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  /** `z-modal` for a surface that replaces the dashboard, `z-dialog` for a confirm on top of one. */
  layer?: 'z-modal' | 'z-dialog'
  size?: keyof typeof WIDTHS
  children: ReactNode
}

/**
 * A panel over the dimmed window (docs/design/app/Add-server.dc.html): square,
 * no border, 24px padding, its title at 20px. The dimming starts under the top
 * bar, so the window controls and the server tabs stay live.
 *
 * It fades and nothing else: a panel that scales or slides draws its edge
 * half way through. On a phone it is a sheet along the bottom edge instead,
 * which slides up from that edge, so no edge of it is drawn moving.
 */
export function Dialog({
  open,
  onClose,
  title,
  layer = 'z-dialog',
  size = 'md',
  children,
}: DialogProps) {
  const { mounted, shown } = usePageFade(open)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // The page under a dialog listens for Escape too; this one is the dialog's.
      e.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onClose])

  if (!mounted) return null

  // Through a portal: an open tile's page is a stacking context, and a dialog
  // rendered inside it would be ordered by the page's layer, not its own
  // (lib/layers.ts).
  return createPortal(
    <div
      inert={!shown}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      // On a phone only the scrim fades: the sheet slides, and fading it too
      // would show the page through it on the way.
      className={`duration-fast phone:duration-panel phone:top-0 phone:items-end phone:overflow-hidden phone:p-0 phone:transition-colors fixed inset-x-0 top-[46px] bottom-0 flex items-start justify-center overflow-y-auto px-2 pt-[74px] pb-6 transition-opacity ease-out ${layer} ${
        shown ? 'bg-scrim opacity-100' : 'bg-scrim phone:bg-transparent phone:opacity-100 opacity-0'
      }`}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`bg-overlay shadow-overlay phone:duration-panel phone:ease-standard phone:max-h-[90dvh] phone:w-full phone:overflow-y-auto phone:p-3 phone:transition-[translate] flex max-w-full flex-col gap-4 p-6 outline-none ${WIDTHS[size]} ${
          shown ? '' : 'phone:translate-y-full'
        }`}
      >
        <h1 className="m-0 text-xl font-semibold">{title}</h1>
        {children}
      </section>
    </div>,
    document.body,
  )
}

/** A dialog's buttons: right-aligned, the main one last. */
export function DialogActions({ children }: { children: ReactNode }) {
  return (
    <div className="phone:*:min-h-11 phone:*:flex-1 mt-1.5 flex justify-end gap-1.5">
      {children}
    </div>
  )
}
