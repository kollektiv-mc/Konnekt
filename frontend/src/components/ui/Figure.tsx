import { Digits } from './Digits'

interface FigureProps {
  label: string
  value: string
  /** A tone for the value: `text-warning` or `text-danger` for a figure that is off. */
  valueClass?: string
}

/**
 * A tile's key figure as the boards draw it: the number at 28px with its
 * label under it. Digits keep one width, so a figure that changes in place
 * does not move its neighbours.
 */
export function Figure({ label, value, valueClass = 'text-text-primary' }: FigureProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span
        className={`text-2xl leading-none font-semibold tracking-[-0.02em] whitespace-nowrap ${valueClass}`}
      >
        <Digits text={value} />
      </span>
      <span className="text-text-muted whitespace-nowrap">{label}</span>
    </div>
  )
}
