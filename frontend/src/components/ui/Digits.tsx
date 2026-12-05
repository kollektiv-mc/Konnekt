import { Fragment } from 'react'

/**
 * A readout whose digits keep one width, so a value that changes in place does
 * not move what follows it. Only the digits are tabular: the font's `tnum`
 * also widens the decimal point, which spaces "4.3" apart.
 */
export function Digits({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\d+)/).map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="tabular-nums">
            {part}
          </span>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  )
}
