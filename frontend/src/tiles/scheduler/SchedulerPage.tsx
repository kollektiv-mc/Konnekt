import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { models } from '../../../wailsjs/go/models'
import { Button } from '../../components/ui/Button'
import { ContextMenu, type MenuItem } from '../../components/ui/ContextMenu'
import { Dialog, DialogActions } from '../../components/ui/Dialog'
import { FadeText } from '../../components/ui/FadeText'
import { FormField } from '../../components/ui/FormField'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import { Page, Panel, PanelBar } from '../../components/ui/Panel'
import { DetailPane } from '../../components/ui/DetailPane'
import { TextInput } from '../../components/ui/TextInput'
import { SwitchState, Toggle } from '../../components/ui/Toggle'
import { useDialogFocus } from '../../hooks/useDialogFocus'
import { Ellipsis } from '../../lib/icons'
import { scheduleRunToastKey } from '../../lib/constants'
import { showToast, withdrawToast } from '../../lib/toast'
import { useUiStore } from '../../stores/useUiStore'
import { graphStopsServer } from './editor/blockMeta'
import { RUN_RUNNING, runOutcome, type RunStatus } from './editor/runStatus'
import { ScheduleChain } from './ScheduleChain'
import { LastRun, RunsTable } from './ScheduleRuns'
import { defMapOf, describeTrigger, lastRunOf, nextRunPhrase, scheduleChain } from './scheduleInfo'

// @xyflow/react is ~370 KB of source and only the graph view renders it, so it
// loads on demand rather than on every launch. Warmed during idle by
// lib/prefetch.ts, which names this exact specifier.
const GraphEditor = lazy(() =>
  import('./editor/GraphEditor').then((m) => ({ default: m.GraphEditor })),
)

// The same key as the editor's own bubble, so one error never shows twice.
const TOAST_ERROR = 'scheduler:error'
const MENU_WIDTH = 192
const NEW_NAME = 'New schedule'

interface Props {
  graphs: models.Graph[]
  blockDefs: models.BlockDef[]
  nextRuns: Record<string, number>
  /** Newest first. */
  runs: models.RunRecord[]
  loading: boolean
  error: string | null
  onSave: (g: models.Graph) => Promise<models.Graph>
  onDelete: (id: string) => Promise<void>
  onSetEnabled: (id: string, enabled: boolean) => Promise<void>
  onRun: (id: string) => Promise<models.RunRecord>
  onPreviewNode: (graph: models.Graph, nodeId: string) => Promise<models.NodePreview>
  /** The run history has changed under the page. */
  onRunFinished: () => void
}

type Dialogs = 'rename' | 'delete' | null

/** A name not yet taken, for a schedule made from nothing or from a copy. */
function freeName(base: string, graphs: readonly models.Graph[]): string {
  const taken = new Set(graphs.map((g) => g.name))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/**
 * The maximized Scheduler: the schedules, and for the selected one what it does
 * and how it has run. "Open graph" swaps the page for the graph editor.
 */
export function SchedulerPage({
  graphs,
  blockDefs,
  nextRuns,
  runs,
  loading,
  error,
  onSave,
  onDelete,
  onSetEnabled,
  onRun,
  onPreviewNode,
  onRunFinished,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [dialog, setDialog] = useState<Dialogs>(null)
  const [draft, setDraft] = useState('')
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [runState, setRunState] = useState<{ graphId: string; status: RunStatus } | null>(null)
  const runTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const menuButton = useRef<HTMLSpanElement>(null)
  const dialogBody = useRef<HTMLDivElement>(null)
  useDialogFocus(dialogBody, 'input', dialog === 'rename' ? 'rename' : '')

  const defs = useMemo(() => defMapOf(blockDefs), [blockDefs])
  const selected = graphs.find((g) => g.id === selectedId) ?? graphs[0] ?? null
  const columns = useMemo(() => (selected ? scheduleChain(selected, defs) : []), [selected, defs])
  const ownRuns = useMemo(
    () => runs.filter((r) => selected && r.graphId === selected.id),
    [runs, selected],
  )

  useEffect(() => {
    if (error) {
      showToast({
        key: TOAST_ERROR,
        category: 'errors',
        tone: 'error',
        title: 'Scheduler error',
        text: error,
        standing: true,
      })
    }
  }, [error])

  useEffect(
    () => () => {
      if (runTimer.current) clearTimeout(runTimer.current)
    },
    [],
  )

  // While the graph is open the bar reads "Close graph" and steps back to this
  // page. The editor's own guard asks first when the graph has unsaved changes.
  useEffect(() => {
    if (!editing) return
    const back = () => setEditing(false)
    useUiStore.getState().setInnerPage({
      label: 'graph',
      close: () => {
        if (!useUiStore.getState().closeGuard?.(back)) back()
      },
    })
    return () => useUiStore.getState().setInnerPage(null)
  }, [editing])

  if (editing) {
    return (
      <Suspense fallback={<div className="h-full w-full" />}>
        <GraphEditor
          graphs={graphs}
          openGraphId={selected?.id}
          blockDefs={blockDefs}
          onSave={onSave}
          onDelete={onDelete}
          onSetEnabled={onSetEnabled}
          onRun={onRun}
          onPreviewNode={onPreviewNode}
        />
      </Suspense>
    )
  }

  const showRunStatus = (graphId: string, status: RunStatus | null) => {
    setRunState(status ? { graphId, status } : null)
    if (runTimer.current) clearTimeout(runTimer.current)
    if (status && !status.failed && status !== RUN_RUNNING) {
      runTimer.current = setTimeout(() => setRunState(null), 4000)
    }
  }

  const run = async (g: models.Graph) => {
    showRunStatus(g.id, RUN_RUNNING)
    withdrawToast(scheduleRunToastKey(g.id))
    try {
      showRunStatus(g.id, runOutcome(await onRun(g.id)))
    } catch {
      // The store has recorded the failure and the page shows it as a bubble.
      showRunStatus(g.id, null)
    }
    onRunFinished()
  }

  // A failed run's reason is in App's bubble, raised from the run's event. The
  // word here brings it back once dismissed, or with its category off.
  const reopenRunToast = (g: models.Graph, status: RunStatus) =>
    showToast(
      {
        key: scheduleRunToastKey(g.id),
        category: 'errors',
        tone: 'error',
        title: `Run failed: ${g.name || 'Untitled'}`,
        text: status.detail ?? status.text,
      },
      true,
    )

  // Each write goes through the store, which records a refusal; the page only
  // has to stay where it was.
  const create = async (graph: Partial<models.Graph>) => {
    setBusy(true)
    try {
      const saved = await onSave(models.Graph.createFrom({ nodes: [], edges: [], ...graph }))
      setSelectedId(saved.id)
      setDetailOpen(true)
    } catch {
      /* shown as a bubble */
    } finally {
      setBusy(false)
    }
  }

  const rename = async (g: models.Graph) => {
    const name = draft.trim()
    setDialog(null)
    if (name === '' || name === g.name) return
    try {
      await onSave(models.Graph.createFrom({ ...g, name }))
    } catch {
      /* shown as a bubble */
    }
  }

  const remove = async (g: models.Graph) => {
    setDialog(null)
    try {
      await onDelete(g.id)
      setSelectedId(null)
    } catch {
      /* the schedule still exists, and the failure is shown as a bubble */
    }
  }

  const toggle = async (g: models.Graph, enabled: boolean) => {
    try {
      await onSetEnabled(g.id, enabled)
    } catch {
      /* the switch reads the stored value, so it stays where it was */
    }
  }

  const openMenu = () => {
    const rect = menuButton.current?.getBoundingClientRect()
    if (rect) setMenuAt({ x: rect.right - MENU_WIDTH, y: rect.bottom })
  }

  const menuItems = (g: models.Graph): MenuItem[] => [
    {
      id: 'rename',
      label: 'Rename',
      onSelect: () => {
        setDraft(g.name)
        setDialog('rename')
      },
    },
    {
      id: 'duplicate',
      label: 'Duplicate',
      onSelect: () =>
        void create({
          ...g,
          id: '',
          name: freeName(`${g.name || 'Untitled'} copy`, graphs),
          enabled: false,
          createdAt: 0,
        }),
    },
    { id: 'delete', label: 'Delete', onSelect: () => setDialog('delete') },
  ]

  const trigger = selected ? describeTrigger(selected, defs) : null
  const next = selected ? nextRuns[selected.id] : 0
  const subtitle = !selected
    ? ''
    : !selected.enabled
      ? [trigger?.long, 'off'].filter(Boolean).join(', ')
      : [trigger?.long, next > 0 ? `next ${nextRunPhrase(next)}` : ''].filter(Boolean).join(', ')
  const status = selected && runState?.graphId === selected.id ? runState.status : null
  const running = status === RUN_RUNNING

  return (
    <Page>
      <Panel
        as="nav"
        aria-label="Schedules"
        className="phone:w-full phone:flex-1 w-60 shrink-0 pb-2"
      >
        <PanelBar title="Scheduler" />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-3">
          {graphs.length === 0 && (
            <p className={`m-0 px-3 py-2 ${error ? 'text-danger' : 'text-text-muted'}`}>
              {error ? 'Scheduler unavailable' : loading ? 'Loading' : 'No schedules'}
            </p>
          )}
          {graphs.map((g) => {
            const when = describeTrigger(g, defs)
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={g === selected}
                onClick={() => {
                  setSelectedId(g.id)
                  setDetailOpen(true)
                }}
                className={`hover:bg-hover phone:py-3 flex shrink-0 cursor-pointer flex-col gap-0.5 px-3 py-2 text-left ${
                  g === selected ? 'bg-hover' : ''
                }`}
              >
                <FadeText className={`font-medium ${g.enabled ? '' : 'text-text-muted'}`}>
                  {g.name || g.id}
                </FadeText>
                <FadeText className="text-text-muted">
                  {g.enabled ? (when?.short ?? 'No trigger') : 'Off'}
                </FadeText>
              </button>
            )
          })}
          <Button
            className="mx-3 mt-3 self-start"
            disabled={busy}
            onClick={() => void create({ name: freeName(NEW_NAME, graphs), enabled: false })}
          >
            New schedule
          </Button>
        </div>
      </Panel>

      {selected && (
        <DetailPane
          detail={{
            open: detailOpen && selected.id === selectedId,
            label: selected.name || 'Schedule',
            onBack: () => setDetailOpen(false),
          }}
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        >
          <Panel className="phone:px-3 phone:py-4 shrink-0 gap-6 px-6 py-5">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h2 className="m-0 text-xl font-semibold tracking-[-0.02em]">
                  <FadeText>{selected.name || selected.id}</FadeText>
                </h2>
                <span className="text-text-secondary">{subtitle}</span>
              </div>
              <div className="flex items-center gap-2">
                {status &&
                  (status.failed ? (
                    <button
                      type="button"
                      className="text-danger cursor-pointer"
                      onClick={() => {
                        reopenRunToast(selected, status)
                        showRunStatus(selected.id, null)
                      }}
                    >
                      {status.text}
                    </button>
                  ) : (
                    <span className="text-text-secondary">{status.text}</span>
                  ))}
                <label className="text-text-secondary mr-1.5 flex items-center gap-2">
                  <Toggle
                    label="Enabled"
                    checked={selected.enabled}
                    onChange={(on) => void toggle(selected, on)}
                  />
                  <SwitchState on={selected.enabled} />
                </label>
                {/* A graph is edited with a pointer and a wide window. */}
                <Button className="phone:hidden" onClick={() => setEditing(true)}>
                  Open graph
                </Button>
                <Button variant="accent" disabled={running} onClick={() => void run(selected)}>
                  {running ? 'Running…' : 'Run now'}
                </Button>
                <span ref={menuButton} className="flex">
                  <IconButton label="More" onClick={openMenu}>
                    <Icon icon={Ellipsis} size="md" />
                  </IconButton>
                </span>
              </div>
            </div>
            {columns.length === 0 ? (
              <p className="text-text-muted m-0">No blocks</p>
            ) : (
              <ScheduleChain columns={columns} />
            )}
          </Panel>
          <LastRun
            run={lastRunOf(ownRuns, selected.id)}
            total={selected.nodes?.length ?? 0}
            stops={graphStopsServer(selected, defs)}
          />
          <RunsTable runs={ownRuns} />
        </DetailPane>
      )}

      {menuAt && selected && (
        <ContextMenu
          at={menuAt}
          items={menuItems(selected)}
          onClose={() => setMenuAt(null)}
          label={`${selected.name || 'Schedule'} actions`}
        />
      )}

      <Dialog
        open={dialog === 'rename'}
        onClose={() => setDialog(null)}
        title="Rename schedule"
        size="sm"
      >
        <div ref={dialogBody} className="contents">
          <FormField label="Name">
            <TextInput
              label="Name"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && selected && void rename(selected)}
            />
          </FormField>
        </div>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button disabled={draft.trim() === ''} onClick={() => selected && void rename(selected)}>
            Rename
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        title="Delete schedule"
        size="sm"
      >
        <p className="text-text-secondary m-0">
          Delete {selected?.name || 'this schedule'}? This cannot be undone.
        </p>
        <DialogActions>
          <Button onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant="danger" onClick={() => selected && void remove(selected)}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Page>
  )
}
