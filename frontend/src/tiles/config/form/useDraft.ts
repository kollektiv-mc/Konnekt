import { useState } from 'react'

/**
 * What a control holds while it is typed into. It follows the file when the
 * value changes under it (Discard, a reload), which an uncontrolled input
 * would not.
 */
export function useDraft(value: string): [string, (v: string) => void] {
  const [draft, setDraft] = useState(value)
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setDraft(value)
  }
  return [draft, setDraft]
}
