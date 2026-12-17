import type { Edge } from '@xyflow/react'
import type { models } from '../../../../wailsjs/go/models'
import { Button } from '../../../components/ui/Button'
import { FadeText } from '../../../components/ui/FadeText'
import { GroupHeading, Inspector, InspectorActions } from '../../../components/ui/Inspector'
import { Segmented } from '../../../components/ui/Segmented'
import { categoryColor, NO_GRAPH_KEYS } from './blockMeta'
import type { BlockFlowNode, NodeData } from './graphMapping'
import type { NodeLastRun } from './lastRun'
import { NodeConfigPanel } from './NodeConfigPanel'
import { NodeDataPanel } from './NodeDataPanel'

export type PanelTab = 'config' | 'data'

const TABS = [
  { value: 'config', label: 'Config' },
  { value: 'data', label: 'Data' },
] as const

interface Props {
  /** The selected node; the inspector is not drawn without one. */
  node: BlockFlowNode | undefined
  def: models.BlockDef | undefined
  edges: Edge[]
  tab: PanelTab
  onTab: (tab: PanelTab) => void
  onChange: (key: string, value: unknown) => void
  /** Called only while the data tab is showing, so a config edit never pays for it. */
  getGraph: () => models.Graph
  /** What the backend says about the selected node, shown on the data tab. */
  warnings?: readonly string[]
  /** The block's part in the last run; absent when it has not run. */
  lastRun?: NodeLastRun | null
  onPreview: (graph: models.Graph, nodeId: string) => Promise<models.NodePreview>
  onOpenDocs: () => void
}

/**
 * The selected block's inspector, the right-hand column of the Graph boards:
 * 320px wide with 16px of padding, its title and its category's colour, then
 * the config fields and the last run, or the data tab's dry run. Opening the
 * block's docs sits at the bottom. It is a column of the page, so selecting a
 * block narrows the canvas rather than covering it.
 */
export function NodePanel({
  node,
  def,
  edges,
  tab,
  onTab,
  onChange,
  getGraph,
  warnings,
  lastRun,
  onPreview,
  onOpenDocs,
}: Props) {
  if (!node) return null
  const data = node.data as NodeData
  return (
    <Inspector className={NO_GRAPH_KEYS}>
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            className="size-2 shrink-0"
            // eslint-disable-next-line no-restricted-syntax -- colour varies per block category (CATEGORY_COLOR)
            style={{ background: categoryColor(def?.category ?? '') }}
          />
          <h2 className="m-0 min-w-0 flex-1 text-sm font-semibold">
            <FadeText>{def?.label ?? data.label}</FadeText>
          </h2>
        </div>
        <Segmented options={[...TABS]} value={tab} onChange={onTab} label="Inspector" />

        {tab === 'config' ? (
          <>
            <NodeConfigPanel
              nodeId={node.id}
              data={data}
              def={def}
              edges={edges}
              onChange={onChange}
            />
            {lastRun && <LastRun run={lastRun} />}
          </>
        ) : (
          <NodeDataPanel
            graph={getGraph()}
            nodeId={node.id}
            warnings={warnings}
            onPreview={onPreview}
          />
        )}

        <InspectorActions>
          <Button variant="quiet" className="self-start px-0!" onClick={onOpenDocs}>
            Open docs
          </Button>
        </InspectorActions>
      </div>
    </Inspector>
  )
}

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-text-muted">{label}</span>
      <span className={tone}>{value}</span>
    </div>
  )
}

function LastRun({ run }: { run: NodeLastRun }) {
  return (
    <div className="mt-1.5 flex flex-col gap-2" data-testid="node-last-run">
      <GroupHeading>Last run</GroupHeading>
      <Row label="Result" value={run.result} tone={run.failed ? 'text-danger' : undefined} />
      {run.duration && <Row label="Duration" value={run.duration} />}
      {run.downtime && <Row label="Downtime" value={run.downtime} />}
      {run.message && (
        <p
          className={`m-0 text-xs break-words ${run.failed ? 'text-danger' : 'text-text-secondary'}`}
        >
          {run.message}
        </p>
      )}
    </div>
  )
}
