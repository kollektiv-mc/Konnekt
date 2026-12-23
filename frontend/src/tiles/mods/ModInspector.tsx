import { Button } from '../../components/ui/Button'
import { FadeText } from '../../components/ui/FadeText'
import { Field, Fields, Inspector, InspectorActions } from '../../components/ui/Inspector'
import type { PhoneDetail } from '../../components/ui/Inspector'
import { fmtBytes } from '../../lib/format'
import { ClientOnlyBadge } from './ClientOnlyBadge'
import type { InstalledMod, ModUpdateInfo } from './useMods'

const SOURCE_LABEL: Record<string, string> = {
  modrinth: 'Modrinth',
  curseforge: 'CurseForge',
  local: 'Local',
}

interface Props {
  mod: InstalledMod | null
  updateInfo?: ModUpdateInfo
  onAbout: () => void
  onChangeVersion: () => void
  onRemove: () => void
  detail?: PhoneDetail
}

/** The right-hand column of the library: the selected mod's facts and what can be done to it. */
export function ModInspector({
  mod,
  updateInfo,
  onAbout,
  onChangeVersion,
  onRemove,
  detail,
}: Props) {
  if (!mod) {
    return (
      <Inspector className="flex-1" detail={detail}>
        <p className="text-text-muted m-0">No mod selected</p>
      </Inspector>
    )
  }
  const isRemote = mod.source !== 'local' && !!mod.projectId
  // versionId, not just projectId: a file identified by its hash as a
  // *secondary* file of a version (EssentialsX ships its modules that way)
  // knows its project but is not itself a version, so there is nothing to
  // switch between.
  const canChange = isRemote && !!mod.versionId
  return (
    <Inspector className="flex-1" detail={detail}>
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="m-0 text-sm font-semibold">
          <FadeText>{mod.displayName}</FadeText>
        </h2>
        {mod.clientOnly && <ClientOnlyBadge />}
      </div>
      <Fields>
        {mod.versionNumber && <Field label="Version">{mod.versionNumber}</Field>}
        {updateInfo?.updateAvailable && (
          <Field label="Latest">{updateInfo.latestVersionNumber}</Field>
        )}
        <Field label="Source">{SOURCE_LABEL[mod.source] ?? mod.source}</Field>
        <Field label="Size">{fmtBytes(mod.sizeBytes)}</Field>
        <Field label="File" copy={mod.fileName}>
          {mod.fileName}
        </Field>
        {mod.modId && (
          <Field label="Mod ID" copy={mod.modId}>
            {mod.modId}
          </Field>
        )}
      </Fields>
      <InspectorActions>
        {isRemote && (
          <Button size="lg" onClick={onAbout}>
            About
          </Button>
        )}
        {canChange && (
          <Button size="lg" onClick={onChangeVersion}>
            Change version
          </Button>
        )}
        <Button variant="danger-quiet" size="lg" onClick={onRemove}>
          Remove
        </Button>
      </InspectorActions>
    </Inspector>
  )
}
