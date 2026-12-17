interface Option<T extends string> {
  value: T
  label: string
  disabled?: boolean
}

interface SegmentedProps<T extends string> {
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
  /** What the choice is of, for assistive tech: "Lines", "Mode". */
  label?: string
}

/**
 * A choice between a few views or modes: a recessed strip with the chosen
 * option on a lighter block. No accent; nothing here is an action.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: SegmentedProps<T>) {
  return (
    <div role="tablist" aria-label={label} className="bg-canvas flex shrink-0 p-0.5">
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            disabled={opt.disabled}
            className={`duration-fast cursor-pointer px-3 py-1 text-base whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              active
                ? 'bg-active-surface text-text-primary'
                : 'text-text-secondary enabled:hover:text-text-primary bg-transparent'
            }`}
          >
            {opt.label}
          </button>
        )
      })}
    </div>
  )
}
