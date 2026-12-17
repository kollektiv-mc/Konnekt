// Size and date formatting used to live here too, as copies of lib/format.ts
// that stopped at MB (a 4 GiB zip read "4096.0 MB"). They are gone; import
// fmtBytes and fmtDate from lib/format instead (#260). What is here is the
// shorter spelling the backup boards draw.
import { fmtBytes } from '../../lib/format'

export function extractID(filename: string): string {
  const m = filename.match(/^(\d{5})_/)
  return m ? m[1] : filename.replace('.zip', '')
}

const GIB = 1024 ** 3
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

/** Whole calendar days from `ms` to `now`, in local time. */
function daysAgo(ms: number, now: number): number {
  const day = (t: number) => {
    const d = new Date(t)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  }
  return Math.round((day(now) - day(ms)) / 86_400_000)
}

/** A size in GB with `digits` decimals; under a GiB it falls back to the shared formatter. */
export function gbLabel(bytes: number, digits: number): string {
  return bytes < GIB ? fmtBytes(bytes) : `${(bytes / GIB).toFixed(digits)} GB`
}

/** "1 h ago": how long since, in one unit, for a figure. */
export function ago(ms: number, now = Date.now()): string {
  const mins = Math.floor((now - ms) / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? 'day' : 'days'} ago`
}

/** "13 h ago" within a day, then the weekday ("Wed"), then the date ("3 Dec"): a list row's age. */
export function ageShort(ms: number, now = Date.now()): string {
  if (now - ms < 86_400_000) return ago(ms, now)
  const d = new Date(ms)
  return daysAgo(ms, now) < 7 ? DAYS[d.getDay()] : `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

/** "Today 10:55", "Yesterday 22:55", "Wed 3 Dec, 11:55": when a backup was made. */
export function whenLabel(ms: number, now = Date.now()): string {
  const d = new Date(ms)
  const days = daysAgo(ms, now)
  if (days === 0) return `Today ${clock(d)}`
  if (days === 1) return `Yesterday ${clock(d)}`
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}, ${clock(d)}`
}

/** "Today", "Yesterday", "29 Nov": the label under a growth bar. */
export function dayLabel(ms: number, now = Date.now()): string {
  const days = daysAgo(ms, now)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  const d = new Date(ms)
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`
}

/** "auto, nightly" to ["auto", "nightly"]: no hash, no blanks, no repeats. */
export function parseTags(text: string): string[] {
  const tags = text
    .split(',')
    .map((t) => t.trim().replace(/^#/, ''))
    .filter(Boolean)
  return [...new Set(tags)]
}
