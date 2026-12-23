import type { InputHTMLAttributes, Ref } from 'react'

/**
 * Shared by every single-line field, the select button and the textarea.
 * `phone:text-md` is 16px: iOS Safari zooms the page into a field whose text
 * is smaller when it takes focus.
 */
export const FIELD_CLASS =
  'bg-canvas text-text-primary placeholder:text-text-muted focus-visible:ring-hairline phone:text-md min-w-0 px-3 py-2 text-base outline-none disabled:opacity-40'

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** The accessible name; the boards draw no visible label beside a search or filter. */
  label: string
  ref?: Ref<HTMLInputElement>
  /** Console lines and literal commands are the only mono text. */
  mono?: boolean
}

export function TextInput({ label, mono, className = '', type = 'text', ...rest }: TextInputProps) {
  return (
    <input
      type={type}
      aria-label={label}
      spellCheck={false}
      className={`${FIELD_CLASS} ${mono ? 'font-mono text-xs' : ''} ${className}`}
      {...rest}
    />
  )
}
