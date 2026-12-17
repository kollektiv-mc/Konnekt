import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { Popover } from '../../components/ui/Popover'
import { usePopover } from '../../hooks/usePopover'
import { Check } from '../../lib/icons'

export interface MenuGroup {
  heading?: string
  options: { value: string; label: string; active: boolean }[]
}

interface Props {
  /** The button's text. */
  label: string
  groups: MenuGroup[]
  /** Receives the group's index and the option's value. */
  onPick: (group: number, value: string) => void
  /** Close after a pick: true for a single choice, false while several can be ticked. */
  closeOnPick?: boolean
  disabled?: boolean
  maxHeight?: number
}

/** A button that opens a menu flush under it, rows of 36px, the chosen ones ticked. */
export function OptionMenu({
  label,
  groups,
  onPick,
  closeOnPick = true,
  disabled,
  maxHeight,
}: Props) {
  const { open, toggle, close } = usePopover()
  return (
    <div className="relative shrink-0">
      <Button onClick={toggle} disabled={disabled} className={open ? 'bg-active-surface' : ''}>
        {label}
      </Button>
      <Popover open={open} onClose={close} align="left" width={200} maxHeight={maxHeight}>
        {groups.map((g, gi) => (
          <div key={g.heading ?? gi}>
            {g.heading && <div className="text-text-muted px-3 pt-2 pb-1">{g.heading}</div>}
            {g.options.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  onPick(gi, o.value)
                  if (closeOnPick) close()
                }}
                className="hover:bg-hover flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left"
              >
                <Icon icon={Check} size="xs" className={o.active ? 'opacity-100' : 'opacity-0'} />
                {o.label}
              </button>
            ))}
          </div>
        ))}
      </Popover>
    </div>
  )
}
