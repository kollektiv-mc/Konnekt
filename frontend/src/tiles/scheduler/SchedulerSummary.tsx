import { useMemo } from 'react'
import type { models } from '../../../wailsjs/go/models'
import { FadeText } from '../../components/ui/FadeText'
import { FillList } from '../../components/ui/FillList'
import { TileMeta } from '../TileWrapper'
import { useTileShape } from '../TileWrapper/useTileShape'
import {
  chainLabels,
  defMapOf,
  describeTrigger,
  downtimeOf,
  fmtSpan,
  lastRunOf,
  resultWord,
  runTime,
  upcoming,
} from './scheduleInfo'

interface Props {
  graphs: models.Graph[]
  blockDefs: models.BlockDef[]
  nextRuns: Record<string, number>
  /** Newest first. */
  runs: models.RunRecord[]
  /** First hydration still in flight, as distinct from no schedules. */
  loading?: boolean
  /** IPC failure. Shown beside cached schedules rather than replacing them. */
  error?: string | null
}

const WIDE_COLUMNS = 'grid-cols-[minmax(0,1fr)_150px_110px_130px]'

/** The block names of a schedule as a row of chips, joined by short lines. */
function Chain({ labels, off }: { labels: string[]; off: boolean }) {
  return (
    <span className="fade-end flex min-w-0 items-center whitespace-nowrap">
      {labels.map((label, i) => (
        // A block can appear twice in one chain, so the position is part of the key.
        <span key={`${i}:${label}`} className="flex shrink-0 items-center">
          {i > 0 && <span className="bg-border-hover h-px w-2.5" />}
          <span
            className={`bg-active-surface px-2 py-[3px] text-xs ${off ? 'text-text-muted' : ''}`}
          >
            {label}
          </span>
        </span>
      ))}
    </span>
  )
}

/** The Scheduler tile on the dashboard: what fires next, or each schedule with its blocks. */
export function SchedulerSummary({ graphs, blockDefs, nextRuns, runs, loading, error }: Props) {
  const shape = useTileShape()
  const defs = useMemo(() => defMapOf(blockDefs), [blockDefs])
  const on = graphs.filter((g) => g.enabled).length

  const meta = error ? (
    <span className="text-danger">Unavailable</span>
  ) : shape === 'strip' || shape === 'column' ? (
    'Next 24 h'
  ) : (
    `${on} on${graphs.length > on ? `, ${graphs.length - on} off` : ''}`
  )

  let body
  if (graphs.length === 0) {
    body = (
      <p className={`m-0 ${error ? 'text-danger' : 'text-text-muted'}`}>
        {error ? 'Scheduler unavailable' : loading ? 'Loading' : 'No schedules'}
      </p>
    )
  } else if (shape === 'strip' || shape === 'column') {
    const soon = upcoming(graphs, nextRuns)
    body =
      soon.length === 0 ? (
        <p className="text-text-muted m-0">Nothing in the next 24 h</p>
      ) : (
        <FillList items={soon} rowHeight={24} keyOf={(r) => r.graph.id}>
          {(r) => (
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <span className="text-text-muted w-12 shrink-0">{runTime(r.at)}</span>
              <FadeText className="flex-1">{r.graph.name || r.graph.id}</FadeText>
            </span>
          )}
        </FillList>
      )
  } else {
    const row = (g: models.Graph) => {
      const next = nextRuns[g.id]
      const last = lastRunOf(runs, g.id)
      const down = last ? downtimeOf(last) : 0
      return {
        labels: chainLabels(g, defs),
        when: !g.enabled
          ? 'Off'
          : next > 0
            ? runTime(next)
            : (describeTrigger(g, defs)?.short ?? ''),
        last: !last ? null : down > 0 ? `Down ${fmtSpan(down)}` : resultWord(last),
        failed: last?.status === 'failed',
      }
    }
    body =
      shape === 'wide' ? (
        <FillList items={graphs} rowHeight={44} keyOf={(g) => g.id}>
          {(g) => {
            const r = row(g)
            return (
              <div
                className={`grid min-w-0 flex-1 items-center gap-x-6 ${WIDE_COLUMNS} ${g.enabled ? '' : 'text-text-muted'}`}
              >
                <Chain labels={r.labels} off={!g.enabled} />
                <span className={g.enabled ? 'font-semibold' : ''}>
                  <FadeText>{g.name || g.id}</FadeText>
                </span>
                <span className="text-text-muted">{r.when}</span>
                <span className={`text-right ${r.failed ? 'text-danger' : 'text-text-muted'}`}>
                  {r.last}
                </span>
              </div>
            )
          }}
        </FillList>
      ) : (
        <FillList
          items={graphs.filter((g) => g.enabled)}
          rowHeight={45}
          gap={8}
          keyOf={(g) => g.id}
        >
          {(g) => {
            const r = row(g)
            return (
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Chain labels={r.labels} off={!g.enabled} />
                <span className="flex min-w-0 items-baseline gap-3">
                  <span
                    className={`max-w-[60%] ${g.enabled ? 'font-semibold' : 'text-text-muted'}`}
                  >
                    <FadeText>{g.name || g.id}</FadeText>
                  </span>
                  <span className="text-text-muted shrink-0">{r.when}</span>
                  <span
                    className={`ml-auto shrink-0 ${r.failed ? 'text-danger' : 'text-text-muted'}`}
                  >
                    {r.last}
                  </span>
                </span>
              </div>
            )
          }}
        </FillList>
      )
  }

  return (
    <>
      <TileMeta>{meta}</TileMeta>
      {body}
    </>
  )
}
