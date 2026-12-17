// aislop-ignore-file code-quality/duplicate-block -- #313
import { memo, useContext } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { SchedulerCtx } from './schedulerContext'
import { Icon } from '../../../components/ui/Icon'
import { fmtDowntime } from '../../../lib/format'
import { ChevronDown, ChevronRight, Power, TriangleAlert } from '../../../lib/icons'
import {
  categoryColor,
  CTRL_PORT_COLOR,
  CTRL_PORT_FALLBACK_IN,
  CTRL_PORT_FALLBACK_OUT,
  isCommandHandleWired,
  nodeEffects,
  NODE_EFFECT_STOPS_SERVER,
  portTypeColor,
  UNRESOLVED_PORT_COLOR,
} from './blockMeta'
import type { BlockFlowNode, NodeData } from './graphMapping'
import { resolveDataPortType } from './portTypes'
import { FadeText } from '../../../components/ui/FadeText'
import { Tooltip } from '../../../components/ui/Tooltip'
import type { models } from '../../../../wailsjs/go/models'

const HEADER_H = 30
const INFO_H = 20
// The status line (the last run's warning) is a line in the hint line's style, so
// it takes the same height.
const STATUS_H = INFO_H
const ROW_H = 22
// Under the last port row.
const BOTTOM_PAD = 4
// Centres a port's 8px dot in its handle, which is the larger grab area (scheduler.css).
const HANDLE_BOX = 'flex items-center justify-center'

// The ring round a block: the run's result while the highlight shows, a cycle
// warning, then the selection. A ring is a shadow, never a border, so nothing
// about the box moves when it changes.
const RING_CLASS = {
  success: 'shadow-[0_0_0_1px_var(--success)]',
  failed: 'shadow-[0_0_0_1px_var(--danger)]',
  cycle: 'shadow-[0_0_0_1px_var(--warning)]',
  selected: 'shadow-[0_0_0_1px_var(--text-primary)]',
  idle: 'hover:shadow-[0_0_0_1px_var(--border-hover)]',
} as const

export const BlockNode = memo(function BlockNode({ data, selected }: NodeProps<BlockFlowNode>) {
  const nd = data as NodeData
  const {
    blockDefs,
    edges,
    collapsed,
    onToggleCollapse,
    nodeRunState,
    nodeDowntimeMs,
    nodeWarning,
    nodeAdvice,
    nodeFailure,
    cycleNodes,
  } = useContext(SchedulerCtx)
  const def = blockDefs.get(nd.blockType)

  const runState = nodeRunState.get(nd.id as string)
  const downtimeMs = nodeDowntimeMs.get(nd.id as string)
  const warning = nodeWarning.get(nd.id as string)
  const advice = nodeAdvice.get(nd.id as string)
  const failure = nodeFailure.get(nd.id as string)
  const inCycle = cycleNodes.has(nd.id as string)

  const color = categoryColor(def?.category ?? '')

  const ctrlIns: string[] = def?.controlInputs ?? []
  const ctrlOuts: string[] = def?.controlOutputs ?? []
  const dataIns: models.DataPort[] = def?.dataInputs ?? []
  const dataOuts: models.DataPort[] = def?.dataOutputs ?? []

  const isCollapsed = collapsed.has(nd.id as string)

  // Required data-input port ids (always shown even when collapsed)
  const requiredKeys = new Set(
    (def?.configSchema ?? []).filter((f) => f.required).map((f) => f.key),
  )

  const visibleDataIns = isCollapsed ? dataIns.filter((p) => requiredKeys.has(p.id)) : dataIns

  type PortEntry = { id: string; label: string; color: string; isData: boolean }
  const leftPorts: PortEntry[] = [
    ...ctrlIns.map((p) => ({
      id: `ctrl:${p}`,
      label: p,
      color: CTRL_PORT_COLOR[p] ?? CTRL_PORT_FALLBACK_IN,
      isData: false,
    })),
    ...visibleDataIns.map((p) => ({
      id: `data:${p.id}`,
      label: p.label,
      color: portTypeColor(p.type),
      isData: true,
    })),
  ]
  const rightPorts: PortEntry[] = [
    ...ctrlOuts.map((p) => ({
      id: `ctrl:${p}`,
      label: p,
      color: CTRL_PORT_COLOR[p] ?? CTRL_PORT_FALLBACK_OUT,
      isData: false,
    })),
    ...dataOuts.map((p) => {
      const resolved = resolveDataPortType(def, p.id, 'output', nd.config)
      const portColor = resolved === 'unresolved' ? UNRESOLVED_PORT_COLOR : portTypeColor(resolved)
      return { id: `data:${p.id}`, label: p.label, color: portColor, isData: true }
    }),
  ]

  // Show first non-empty required config value as a hint
  const hint = def?.configSchema
    ?.filter((f) => f.required && f.key !== '_collapsed')
    .map((f) => nd.config?.[f.key])
    .find((v) => v !== undefined && v !== '')

  // All data-input ports (used for rendering hidden handles so edges don't break)
  const allDataInPorts: PortEntry[] = dataIns.map((p) => ({
    id: `data:${p.id}`,
    label: p.label,
    color: portTypeColor(p.type),
    isData: true,
  }))
  const hiddenDataIns = isCollapsed
    ? allDataInPorts.filter((p) => !visibleDataIns.some((v) => `data:${v.id}` === p.id))
    : []

  const stopsServer = nodeEffects(
    def,
    nd.blockType,
    nd.config,
    isCommandHandleWired(nd.id as string, edges),
  ).includes(NODE_EFFECT_STOPS_SERVER)

  const bodyH = Math.max(1, leftPorts.length, rightPorts.length) * ROW_H + BOTTOM_PAD
  // The line holds only what the last run could not finish; the server-stopping
  // effect and any advice live in the header (icons), so they add no height.
  const hasStatusLine = warning !== undefined
  const aboveBodyH = HEADER_H + (hint !== undefined ? INFO_H : 0) + (hasStatusLine ? STATUS_H : 0)
  const totalH = aboveBodyH + bodyH
  const portTop = aboveBodyH

  const ring =
    runState === 'success'
      ? RING_CLASS.success
      : runState === 'failed'
        ? RING_CLASS.failed
        : inCycle
          ? RING_CLASS.cycle
          : selected
            ? RING_CLASS.selected
            : RING_CLASS.idle

  const hasExpandablePorts = dataIns.length > visibleDataIns.length || dataIns.length > 0

  const stopsServerTip =
    downtimeMs !== undefined
      ? `Stops the server; last downtime ${fmtDowntime(downtimeMs)}`
      : 'Stops the server'

  // The triangle is the block's "look at this": grey while the backend has
  // advice about it, red once it failed in the last run. It says which in its
  // name, the failure first, so the reason is there without opening the panel.
  const failed = failure !== undefined
  const flagTip = [
    ...(failed ? [failure ? `Failed in the last run: ${failure}` : 'Failed in the last run'] : []),
    ...(advice ?? []),
  ].join('\n')

  return (
    <div
      className={`group bg-elevated relative w-[190px] ${ring}`}
      // eslint-disable-next-line no-restricted-syntax -- height is computed from the port count
      style={{ height: totalH }}
    >
      {runState === 'running' && (
        <span
          aria-hidden
          className="node-running-ring pointer-events-none absolute inset-0 shadow-[0_0_0_2px_var(--accent)]"
        />
      )}

      <div className="flex h-[30px] items-center gap-2 px-3 font-semibold">
        <span
          aria-hidden
          className="size-2 shrink-0"
          // eslint-disable-next-line no-restricted-syntax -- colour varies per block category (CATEGORY_COLOR)
          style={{ background: color }}
        />
        <span className="min-w-0 flex-1">
          <FadeText>{nd.label}</FadeText>
        </span>
        {hasExpandablePorts && (
          <button
            type="button"
            onClick={() => onToggleCollapse(nd.id as string)}
            className="nodrag text-text-muted hover:text-text-primary flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            aria-label={isCollapsed ? 'Expand ports' : 'Collapse ports'}
          >
            <Icon icon={isCollapsed ? ChevronRight : ChevronDown} size="xs" />
          </button>
        )}
        {stopsServer && (
          <span
            role="img"
            aria-label={stopsServerTip}
            className="text-text-muted flex shrink-0 items-center"
          >
            <Icon icon={Power} size="xs" />
          </span>
        )}
        {flagTip !== '' && (
          <span
            role="img"
            aria-label={flagTip}
            data-testid="node-flag"
            className={`flex shrink-0 items-center ${failed ? 'text-danger' : 'text-text-muted'}`}
          >
            <Icon icon={TriangleAlert} size="xs" />
          </span>
        )}
      </div>

      {hint !== undefined && (
        <div className="text-text-muted border-border-subtle text-1xs border-b-hairline flex h-5 items-center px-3">
          <FadeText>{String(hint)}</FadeText>
        </div>
      )}

      {/* What the last run could not finish (the node still completed) */}
      {warning !== undefined && (
        <div className="text-warning border-border-subtle text-1xs border-b-hairline flex h-5 items-center px-3">
          <Tooltip text={warning}>
            <span className="min-w-0 flex-1">
              <FadeText>Warning: {warning}</FadeText>
            </span>
          </Tooltip>
        </div>
      )}

      {leftPorts.map((p, i) => (
        <div
          key={p.id}
          className="text-text-secondary text-1xs absolute left-3 flex h-[22px] items-center"
          // eslint-disable-next-line no-restricted-syntax -- top is computed from the port index
          style={{ top: portTop + i * ROW_H }}
        >
          {p.label}
        </div>
      ))}
      {rightPorts.map((p, i) => (
        <div
          key={p.id}
          className="text-text-secondary text-1xs absolute right-3 flex h-[22px] items-center text-right"
          // eslint-disable-next-line no-restricted-syntax -- top is computed from the port index
          style={{ top: portTop + i * ROW_H }}
        >
          {p.label}
        </div>
      ))}

      {/* The Handle's own box is xyflow's grab and drop area, wider than the 8px dot inside it. */}
      {leftPorts.map((p, i) => (
        <Handle
          key={p.id}
          id={p.id}
          type="target"
          position={Position.Left}
          className={HANDLE_BOX}
          // eslint-disable-next-line no-restricted-syntax -- top is computed from the port index
          style={{ top: portTop + i * ROW_H + ROW_H / 2 }}
        >
          <PortDot color={p.color} />
        </Handle>
      ))}

      {/* Hidden handles for collapsed data-in ports — keeps existing edges valid */}
      {hiddenDataIns.map((p) => (
        <Handle
          key={p.id}
          id={p.id}
          type="target"
          position={Position.Left}
          className="pointer-events-none h-0 w-0 opacity-0"
          // eslint-disable-next-line no-restricted-syntax -- top is computed from the port index
          style={{ top: portTop + ROW_H / 2 }}
        />
      ))}

      {rightPorts.map((p, i) => (
        <Handle
          key={p.id}
          id={p.id}
          type="source"
          position={Position.Right}
          className={HANDLE_BOX}
          // eslint-disable-next-line no-restricted-syntax -- top is computed from the port index
          style={{ top: portTop + i * ROW_H + ROW_H / 2 }}
        >
          <PortDot color={p.color} />
        </Handle>
      ))}
    </div>
  )
})

function PortDot({ color }: { color: string }) {
  return (
    <span
      className="pointer-events-none block size-2 rounded-full"
      // eslint-disable-next-line no-restricted-syntax -- port colour varies by data type and control port
      style={{ background: color }}
    />
  )
}
