import { useEffect, useState } from 'react'
import type { models } from '../../../../wailsjs/go/models'
import { FadeText } from '../../../components/ui/FadeText'
import { GroupHeading } from '../../../components/ui/Inspector'
import { errMsg } from '../../../lib/ipc'

interface Props {
  graph: models.Graph
  nodeId: string
  /** What the backend says about this node (GraphWarning), if anything. */
  warnings?: readonly string[]
  onPreview: (graph: models.Graph, nodeId: string) => Promise<models.NodePreview>
}

// Live dry-run "spreadsheet": attributes the node references/defines with their
// current values, plus a console line for what the block would do. No side effects.
export function NodeDataPanel({ graph, nodeId, warnings = [], onPreview }: Props) {
  const [preview, setPreview] = useState<models.NodePreview | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setError(null)
    onPreview(graph, nodeId)
      .then((p) => {
        if (!cancelled) setPreview(p)
      })
      .catch((e) => {
        if (!cancelled) setError(errMsg(e))
      })
    return () => {
      cancelled = true
    }
  }, [graph, nodeId, onPreview])

  const attributes = preview?.attributes ?? []
  const lines = preview?.console ?? []

  return (
    <div className="flex flex-col gap-3">
      {error && <p className="text-danger m-0">{error}</p>}

      {warnings.length > 0 && (
        <div className="flex flex-col gap-2" data-testid="node-warnings">
          <GroupHeading>Warnings</GroupHeading>
          {warnings.map((w, i) => (
            <p key={i} className="text-text-secondary m-0 text-xs">
              {w}
            </p>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <GroupHeading>Attributes</GroupHeading>
        {attributes.length > 0 ? (
          attributes.map((a) => (
            <div key={a.name} className="flex justify-between gap-3">
              <span className={a.writable ? 'text-text-primary' : 'text-text-muted'}>
                @{a.name}
                {!a.writable && a.type !== 'custom' && ' (read-only)'}
                {a.type === 'custom' && ' (custom)'}
              </span>
              <span className={`min-w-0 ${a.error ? 'text-danger' : 'text-text-secondary'}`}>
                <FadeText>{a.error ? a.error : a.value === '' ? 'Empty' : a.value}</FadeText>
              </span>
            </div>
          ))
        ) : (
          <span className="text-text-muted">None</span>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <GroupHeading>Console</GroupHeading>
        <div className="bg-canvas flex min-h-9 flex-col gap-0.5 px-3 py-2 font-mono text-xs">
          {lines.length > 0 ? (
            lines.map((line, i) => {
              const isError = line.startsWith('ERROR') || line.startsWith('would fail')
              return (
                <span key={i} className={isError ? 'text-danger' : 'text-text-secondary'}>
                  {line}
                </span>
              )
            })
          ) : (
            <span className="text-text-muted">None</span>
          )}
        </div>
      </div>
    </div>
  )
}
