interface ColorSwatchProps {
  hex: string
  selected: boolean
  onClick: () => void
  label?: string
}

/** The chosen mark on the boards: a 1px ring parted from the swatch by a 2px canvas gap. */
export const SELECTED_RING = 'shadow-[0_0_0_2px_var(--bg-base),0_0_0_3px_var(--text-primary)]'

export function ColorSwatch({ hex, selected, onClick, label }: ColorSwatchProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ?? hex}
      aria-pressed={selected}
      className={`size-7 shrink-0 cursor-pointer ${selected ? SELECTED_RING : ''}`}
      // eslint-disable-next-line no-restricted-syntax -- hex is an arbitrary runtime color, not a static token
      style={{ background: hex }}
    />
  )
}
