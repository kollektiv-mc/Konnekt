import { useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Dialog, DialogActions } from '../../components/ui/Dialog'
import { Toggle } from '../../components/ui/Toggle'
import type { ResolvedDependency } from './useMods'
import { isManualOnly } from './useMods'
import { ManualDownloadLink } from './ManualDownloadLink'
import { Tag } from '../../components/ui/Tag'

interface Props {
  primaryVersionId: string
  // Null while closed. Kept drawn through the closing fade.
  dependencies: ResolvedDependency[] | null
  // The primary version does not load on a dedicated server. Warned about
  // rather than refused: the metadata is the author's claim and is sometimes
  // wrong, so the user keeps the last word.
  clientOnly?: boolean
  onConfirm: (versionIds: string[]) => void
  onCancel: () => void
  // The install the confirm started, while it runs, and why it failed. The
  // dialog stays open across both: a refused install (admin tier through
  // Remote Access, where nobody may answer) is told to the person who clicked
  // Install, in the surface they are looking at, and can be retried from it.
  busy?: boolean
  error?: string | null
}

export function DependencyDialog({
  primaryVersionId,
  dependencies: requested,
  clientOnly = false,
  onConfirm,
  onCancel,
  busy = false,
  error = null,
}: Props) {
  // Kept through the closing fade, when the request is already null.
  const [shown, setShown] = useState(requested)
  if (requested && requested !== shown) setShown(requested)
  const dependencies = shown ?? []

  // required deps are auto-selected and locked; optional are toggleable
  const [optionalSelected, setOptionalSelected] = useState<Set<string>>(new Set())

  const toggleOptional = (versionId: string) => {
    setOptionalSelected((prev) => {
      const next = new Set(prev)
      if (next.has(versionId)) next.delete(versionId)
      else next.add(versionId)
      return next
    })
  }

  const handleConfirm = () => {
    const ids = [primaryVersionId]
    for (const dep of dependencies) {
      // A file Konnekt may not download is the user's to fetch from its page;
      // its id in the list would only fail the whole install.
      if (dep.alreadyInstalled || isManualOnly(dep.version)) continue
      if (dep.required || optionalSelected.has(dep.version.id)) {
        ids.push(dep.version.id)
      }
    }
    onConfirm(ids)
  }

  const required = dependencies.filter((d) => d.required)
  const optional = dependencies.filter((d) => !d.required)
  const manualRequired = required.some((d) => !d.alreadyInstalled && isManualOnly(d.version))

  // z-dialog because ModPreviewDialog (z-modal) is one of the surfaces that
  // opens this (lib/layers.ts).
  return (
    <Dialog
      open={requested !== null}
      onClose={onCancel}
      title={dependencies.length > 0 ? 'Dependencies' : 'Client-only mod'}
      layer="z-dialog"
      size="sm"
    >
      {clientOnly && (
        <p className="text-warning m-0">
          This version is marked client only: it does not load on a dedicated server, and some
          client-only mods stop a server from starting. Install it only if you know the server needs
          it.
        </p>
      )}
      {required.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-text-secondary">Required</div>
          {required.map((dep) => (
            <DepRow key={dep.projectId} dep={dep} checked locked={!dep.alreadyInstalled} />
          ))}
        </div>
      )}
      {optional.length > 0 && (
        <div className="flex flex-col gap-1">
          <div className="text-text-secondary">Optional</div>
          {optional.map((dep) => (
            <DepRow
              key={dep.projectId}
              dep={dep}
              checked={optionalSelected.has(dep.version.id)}
              locked={false}
              onChange={() => toggleOptional(dep.version.id)}
            />
          ))}
        </div>
      )}
      {manualRequired && (
        <p className="text-warning m-0">
          Download the linked mods yourself, then add them with Add files.
        </p>
      )}
      {error && (
        <p role="alert" className="text-danger m-0 break-words">
          {error}
        </p>
      )}
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button onClick={handleConfirm} disabled={busy}>
          {busy ? 'Installing…' : clientOnly ? 'Install anyway' : 'Install'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

function DepRow({
  dep,
  checked,
  locked,
  onChange,
}: {
  dep: ResolvedDependency
  checked: boolean
  locked: boolean
  onChange?: () => void
}) {
  const manual = !dep.alreadyInstalled && isManualOnly(dep.version)
  return (
    <div className={`flex items-center gap-3 py-1.5 ${dep.alreadyInstalled ? 'opacity-50' : ''}`}>
      <div className="min-w-0 flex-1">
        <span>{dep.projectTitle}</span>
        {dep.version.versionNumber && (
          <span className="text-text-muted ml-2">{dep.version.versionNumber}</span>
        )}
      </div>
      {manual && (
        <ManualDownloadLink url={dep.version.pageUrl} label="Download" className="shrink-0" />
      )}
      {dep.alreadyInstalled && <Tag>Installed</Tag>}
      {!manual && !dep.alreadyInstalled && (
        <Toggle
          label={`Install ${dep.projectTitle}`}
          checked={checked}
          disabled={locked}
          onChange={() => onChange?.()}
        />
      )}
    </div>
  )
}
