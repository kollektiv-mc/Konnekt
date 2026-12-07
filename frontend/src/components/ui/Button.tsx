import type { ButtonHTMLAttributes, ReactNode } from 'react'

/**
 * The app's button, as drawn on the boards in docs/design/app: square, no
 * border, 13px.
 *
 * `accent` is for the one main action in a page's top row. Inspector buttons
 * are `neutral`. `quiet` shows its frame only on hover, for a row of actions
 * that would otherwise read as a wall of buttons.
 */
const VARIANTS = {
  neutral: 'bg-hover text-text-primary enabled:hover:bg-active-surface',
  accent: 'bg-accent text-canvas font-semibold enabled:hover:brightness-110',
  quiet:
    'text-text-secondary enabled:hover:bg-hover enabled:hover:text-text-primary bg-transparent',
  danger: 'bg-hover text-danger enabled:hover:bg-danger/10',
  'danger-quiet': 'text-danger enabled:hover:bg-danger/10 bg-transparent',
} as const

const SIZES = {
  sm: 'px-3 py-0.5',
  md: 'px-3 py-1.5',
  lg: 'px-3 py-2',
} as const

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  size?: keyof typeof SIZES
  children: ReactNode
}

export function Button({
  variant = 'neutral',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`duration-fast shrink-0 cursor-pointer text-base whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
