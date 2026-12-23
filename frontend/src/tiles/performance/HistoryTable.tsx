import { useMemo, useState } from 'react'
import type { StatsSnapshot } from './usePerformanceHistory'
import { tpsColor, fmtTime, fmtTps } from './helpers'
import { Digits } from '../../components/ui/Digits'
import { Icon } from '../../components/ui/Icon'
import { Panel } from '../../components/ui/Panel'
import { ChevronDown } from '../../lib/icons'

type SortKey = 'timestamp' | 'tps' | 'ramUsedMB' | 'ramPct' | 'cpuPercent' | 'players'
type SortDir = 'asc' | 'desc'

// On a phone's width the megabytes go and the percentage takes the plain name.
const COLUMNS: { key: SortKey; label: string; phone?: string }[] = [
  { key: 'timestamp', label: 'Time' },
  { key: 'tps', label: 'TPS' },
  { key: 'ramUsedMB', label: 'Memory (MB)', phone: '' },
  { key: 'ramPct', label: 'Memory %', phone: 'Memory' },
  { key: 'cpuPercent', label: 'CPU %' },
  { key: 'players', label: 'Players' },
]

// Header and rows share one grid so the columns agree, and both reserve the
// same scrollbar gutter so the body's bar does not push its columns out of line.
const ROW = 'grid grid-cols-6 gap-3 px-3 phone:grid-cols-[auto_repeat(4,minmax(0,1fr))]'
const PHONE_HIDDEN = 'phone:hidden'
const GUTTER = '[scrollbar-gutter:stable]'

const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0)

/** min · avg · max of one column, as the text the summary row shows. */
function span(values: number[], text: (n: number) => string): string {
  if (values.length === 0) return '—'
  return `${text(Math.min(...values))} · ${text(avg(values))} · ${text(Math.max(...values))}`
}

/** The samples of the chosen window as a sortable table, newest first. */
export function HistoryTable({ samples }: { samples: StatsSnapshot[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('timestamp')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  const rows = useMemo(() => {
    const withPct = samples.map((s) => ({
      ...s,
      ramPct: s.ramTotalMB > 0 ? (s.ramUsedMB / s.ramTotalMB) * 100 : 0,
    }))
    return withPct.sort((a, b) =>
      sortDir === 'asc' ? a[sortKey] - b[sortKey] : b[sortKey] - a[sortKey],
    )
  }, [samples, sortKey, sortDir])

  const summary = useMemo(() => {
    const tps = samples.filter((s) => s.tps >= 0).map((s) => s.tps)
    return {
      tps: span(tps, (n) => n.toFixed(1)),
      ram: span(
        samples.map((s) => s.ramUsedMB),
        (n) => String(Math.round(n)),
      ),
      pct: span(
        samples.filter((s) => s.ramTotalMB > 0).map((s) => (s.ramUsedMB / s.ramTotalMB) * 100),
        (n) => `${n.toFixed(0)}%`,
      ),
      cpu: span(
        samples.map((s) => s.cpuPercent),
        (n) => `${n.toFixed(0)}%`,
      ),
      players: span(
        samples.map((s) => s.players),
        (n) => n.toFixed(Number.isInteger(n) ? 0 : 1),
      ),
      avgTps: avg(tps),
    }
  }, [samples])

  const sortBy = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir('desc')
    }
  }

  return (
    <Panel className="flex-1 pt-1">
      <div className={`${ROW} shrink-0 overflow-y-hidden py-2 ${GUTTER}`}>
        {COLUMNS.map(({ key, label, phone }) => (
          <button
            key={key}
            type="button"
            onClick={() => sortBy(key)}
            aria-label={`Sort by ${label}`}
            className={`duration-fast flex cursor-pointer items-center gap-1 text-left whitespace-nowrap transition-colors ${
              sortKey === key ? 'text-text-primary' : 'text-text-muted hover:text-text-secondary'
            } ${phone === '' ? PHONE_HIDDEN : ''}`}
          >
            {phone ? (
              <>
                <span className="phone:hidden">{label}</span>
                <span className="desk:hidden">{phone}</span>
              </>
            ) : (
              label
            )}
            {sortKey === key && (
              <Icon
                icon={ChevronDown}
                size="xs"
                className={sortDir === 'asc' ? 'rotate-180' : ''}
              />
            )}
          </button>
        ))}
      </div>

      <div className={`min-h-0 flex-1 overflow-y-auto ${GUTTER}`}>
        {samples.length > 0 && (
          // Three figures to a cell do not fit a phone's columns; the charts carry them there.
          <div className={`${ROW} text-text-secondary bg-hover phone:hidden py-1.5`}>
            <span>Min · avg · max</span>
            <span className={tpsColor(summary.avgTps)}>{summary.tps}</span>
            <span>{summary.ram}</span>
            <span>{summary.pct}</span>
            <span>{summary.cpu}</span>
            <span>{summary.players}</span>
          </div>
        )}
        {rows.length === 0 && (
          <div className="text-text-muted px-3 py-4">No data in this range</div>
        )}
        {rows.map((row) => (
          <div key={row.timestamp} className={`${ROW} hover:bg-hover py-1.5`}>
            <span className="text-text-muted">
              <Digits text={fmtTime(row.timestamp)} />
            </span>
            <span className={tpsColor(row.tps)}>{fmtTps(row.tps)}</span>
            <span className={`text-text-secondary ${PHONE_HIDDEN}`}>
              {Math.round(row.ramUsedMB)} / {Math.round(row.ramTotalMB)}
            </span>
            <span className="text-text-secondary">{row.ramPct.toFixed(0)}%</span>
            <span className="text-text-secondary">{row.cpuPercent.toFixed(1)}%</span>
            <span className="text-text-secondary">{row.players}</span>
          </div>
        ))}
      </div>
    </Panel>
  )
}
