const SIZES = { 18: 'size-4.5', 24: 'size-6', 32: 'size-8', 48: 'size-12' } as const

/** A mod's icon, or a plain block where it has none. */
export function ModIcon({ url, size }: { url?: string; size: keyof typeof SIZES }) {
  const box = `${SIZES[size]} shrink-0`
  return url ? (
    <img src={url} alt="" className={`${box} object-cover`} />
  ) : (
    <span className={`${box} bg-active-surface`} />
  )
}
