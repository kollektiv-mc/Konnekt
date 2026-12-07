import './scheduler.css'
import { useScheduler } from '../../hooks/useScheduler'
import { useRunHistory } from './useRunHistory'
import { SchedulerPage } from './SchedulerPage'
import { SchedulerSummary } from './SchedulerSummary'
import type { TileProps } from '../../types'

export function SchedulerTile({ serverId, maximized }: TileProps) {
  const {
    graphs,
    blockDefs,
    nextRuns,
    loading,
    hydrated,
    error,
    saveGraph,
    deleteGraph,
    setEnabled,
    runGraph,
    previewNode,
  } = useScheduler(serverId)
  const { runs, refresh } = useRunHistory(serverId, nextRuns)
  const loadingFirst = loading && !hydrated

  if (!maximized) {
    return (
      <SchedulerSummary
        graphs={graphs}
        blockDefs={blockDefs}
        nextRuns={nextRuns}
        runs={runs}
        loading={loadingFirst}
        error={error}
      />
    )
  }

  return (
    <SchedulerPage
      graphs={graphs}
      blockDefs={blockDefs}
      nextRuns={nextRuns}
      runs={runs}
      loading={loadingFirst}
      error={error}
      onSave={saveGraph}
      onDelete={deleteGraph}
      onSetEnabled={setEnabled}
      onRun={runGraph}
      onPreviewNode={previewNode}
      onRunFinished={refresh}
    />
  )
}
