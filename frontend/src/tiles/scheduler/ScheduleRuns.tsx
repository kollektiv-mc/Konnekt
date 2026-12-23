import type { models } from '../../../wailsjs/go/models'
import { FadeText } from '../../components/ui/FadeText'
import { Panel } from '../../components/ui/Panel'
import { downtimeOf, fmtSpan, resultWord, triggerWord } from './scheduleInfo'

const COLUMNS =
  'grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.7fr)] max-sm:grid-cols-3'

const monthOf = (d: Date) => d.toLocaleString([], { month: 'short' })

/** "30 Nov". */
const fmtDay = (ms: number) => `${new Date(ms).getDate()} ${monthOf(new Date(ms))}`

/** "Sun 30 Nov, 04:00". */
function fmtStarted(ms: number): string {
  const d = new Date(ms)
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${d.toLocaleString([], { weekday: 'short' })} ${fmtDay(ms)}, ${time}`
}

const spanOf = (r: models.RunRecord) => fmtSpan(r.finishedAt - r.startedAt)

function Figure({ value, label, tone = '' }: { value: string; label: string; tone?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 px-6 py-4">
      <span className={`text-xl font-semibold ${tone}`}>{value}</span>
      <span className="text-text-muted">{label}</span>
    </div>
  )
}

/** The figures of a schedule's newest run, each read from that run's own record. */
export function LastRun({
  run,
  total,
  stops,
}: {
  run: models.RunRecord | undefined
  /** How many blocks the schedule has now. */
  total: number
  stops: boolean
}) {
  if (!run) {
    return (
      <div className="bg-surface flex shrink-0">
        <p className="text-text-muted m-0 px-6 py-4">Not run yet</p>
      </div>
    )
  }
  const down = downtimeOf(run)
  return (
    <div className="bg-surface flex shrink-0">
      <Figure value={fmtDay(run.startedAt)} label="Last run" />
      <Figure
        value={resultWord(run)}
        label="Result"
        tone={run.status === 'failed' ? 'text-danger' : ''}
      />
      <Figure value={spanOf(run)} label="Duration" />
      {(stops || down > 0) && <Figure value={down > 0 ? fmtSpan(down) : '—'} label="Downtime" />}
      <Figure value={`${run.nodes?.length ?? 0} of ${total}`} label="Blocks run" />
    </div>
  )
}

/** Every run of one schedule, newest first. */
export function RunsTable({ runs }: { runs: models.RunRecord[] }) {
  return (
    <Panel className="flex-1 overflow-y-auto p-2">
      <h2 className="m-0 px-4 pt-2 pb-1 text-base font-semibold">Runs</h2>
      <div className={`text-text-muted grid items-center gap-x-4 px-4 py-2 ${COLUMNS}`}>
        <span>Started</span>
        <span>Result</span>
        <span>Duration</span>
        <span className="max-sm:hidden">Downtime</span>
        <span className="text-right max-sm:hidden">Trigger</span>
      </div>
      {runs.length === 0 && (
        <p className="border-border-subtle border-t-hairline text-text-muted m-0 px-4 py-3">
          No runs yet
        </p>
      )}
      {runs.map((r) => {
        const down = downtimeOf(r)
        return (
          <div
            key={r.id}
            className={`border-border-subtle border-t-hairline grid shrink-0 items-center gap-x-4 px-4 py-3 ${COLUMNS}`}
          >
            <span>{fmtStarted(r.startedAt)}</span>
            <span className={r.status === 'failed' ? 'text-danger min-w-0' : 'min-w-0'}>
              <FadeText>{r.status === 'failed' && r.error ? r.error : resultWord(r)}</FadeText>
            </span>
            <span className="text-text-secondary whitespace-nowrap">
              {r.status === 'running' ? '' : spanOf(r)}
            </span>
            <span className="text-text-secondary whitespace-nowrap max-sm:hidden">
              {down > 0 ? fmtSpan(down) : '—'}
            </span>
            <span className="text-text-secondary text-right max-sm:hidden">
              {triggerWord(r.trigger)}
            </span>
          </div>
        )
      })}
    </Panel>
  )
}
