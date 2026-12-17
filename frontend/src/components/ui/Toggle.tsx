interface ToggleProps {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  label?: string
}

/**
 * The switch from the boards: a 32 by 18 block with a square knob. On is grey,
 * not accent: the accent fill is kept for a page's one main action.
 */
export function Toggle({ checked, onChange, disabled, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`duration-fast relative h-[18px] w-8 shrink-0 cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? 'bg-text-secondary' : 'bg-active-surface'
      }`}
    >
      <span
        className={`duration-fast absolute top-[3px] left-[3px] size-3 transition-[translate,background-color] ${
          checked ? 'bg-canvas translate-x-3.5' : 'bg-text-secondary translate-x-0'
        }`}
      />
    </button>
  )
}

/**
 * The word beside a switch. Both words share one cell and the hidden one keeps
 * its width, so flipping the switch never moves what sits beside it.
 */
export function SwitchState({ on }: { on: boolean }) {
  return (
    <span className="grid">
      <span className={`col-start-1 row-start-1 ${on ? '' : 'invisible'}`}>On</span>
      <span className={`col-start-1 row-start-1 ${on ? 'invisible' : ''}`}>Off</span>
    </span>
  )
}
