import { describe, it, expect } from 'vitest'
import { ago, ageShort, dayLabel, extractID, gbLabel, parseTags, whenLabel } from './format'

// Local time on both sides, so the clock does not depend on the machine's zone.
const NOW = new Date(2025, 11, 5, 12, 0).getTime()
const at = (day: number, h = 10, m = 55) => new Date(2025, 11, day, h, m).getTime()

describe('backup formats', () => {
  it('reads an id from the file name', () => {
    expect(extractID('48213_a.zip')).toBe('48213')
    expect(extractID('manual.zip')).toBe('manual')
  })

  it('labels a size in GB, falling back under a GiB', () => {
    expect(gbLabel(101.24 * 1024 ** 3, 0)).toBe('101 GB')
    expect(gbLabel(95.61 * 1024 ** 3, 1)).toBe('95.6 GB')
    expect(gbLabel(2048, 0)).toBe('2 KB')
  })

  it('says how long ago in one unit', () => {
    expect(ago(NOW - 30_000, NOW)).toBe('Just now')
    expect(ago(NOW - 5 * 60_000, NOW)).toBe('5 min ago')
    expect(ago(NOW - 13 * 3_600_000, NOW)).toBe('13 h ago')
    expect(ago(NOW - 3 * 86_400_000, NOW)).toBe('3 days ago')
  })

  it('shortens a row age to hours, a weekday, then a date', () => {
    expect(ageShort(NOW - 3_600_000, NOW)).toBe('1 h ago')
    expect(ageShort(at(3), NOW)).toBe('Wed')
    expect(ageShort(new Date(2025, 10, 20).getTime(), NOW)).toBe('20 Nov')
  })

  it('writes when a backup was made', () => {
    expect(whenLabel(at(5), NOW)).toBe('Today 10:55')
    expect(whenLabel(at(4, 22), NOW)).toBe('Yesterday 22:55')
    expect(whenLabel(at(3, 11), NOW)).toBe('Wed 3 Dec, 11:55')
  })

  it('labels the day under a bar', () => {
    expect(dayLabel(at(5), NOW)).toBe('Today')
    expect(dayLabel(at(4), NOW)).toBe('Yesterday')
    expect(dayLabel(new Date(2025, 10, 29).getTime(), NOW)).toBe('29 Nov')
  })
  it('parses tags without hashes, blanks or repeats', () => {
    expect(parseTags(' #auto, keep,, auto ')).toEqual(['auto', 'keep'])
    expect(parseTags('')).toEqual([])
  })
})
