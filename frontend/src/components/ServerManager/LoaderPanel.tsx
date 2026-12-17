import { useEffect, useState } from 'react'
import { useLoaderStore } from '../../stores/useLoaderStore'
import { usePopover } from '../../hooks/usePopover'
import { ChevronDown } from '../../lib/icons'
import { loaderLabel } from '../../lib/loaders'
import { Button } from '../ui/Button'
import { FadeText } from '../ui/FadeText'
import { Icon } from '../ui/Icon'
import { Popover } from '../ui/Popover'
import { Tag } from '../ui/Tag'
import { FIELD_CLASS } from '../ui/TextInput'
import { Toggle } from '../ui/Toggle'
import type { ServerConfig } from '../../types'

interface Props {
  config: ServerConfig
  /** Bumped by the manager after an update, to re-read the installed build. */
  refreshKey?: number
}

/**
 * The loader section of the server detail: which build is installed, and a
 * dropdown of the builds it can move to. The list opens over the dialog, so
 * a long one takes no room in it.
 */
export function LoaderPanel({ config, refreshKey = 0 }: Props) {
  const store = useLoaderStore()
  const { load, openUpdate, phase, showDialog } = store
  // The store holds one server's reading at a time. Until it is this server's,
  // nothing from it is shown: the first render after a switch lands before the
  // effect below has asked for anything, and would otherwise list the previous
  // server's builds with an Update button wired to this one.
  const mine = store.statusFor === config.id
  const status = mine ? store.status : null
  const versions = mine ? store.versions : []
  const loading = store.loading || !mine
  const error = mine ? store.error : null
  const [showBeta, setShowBeta] = useState(false)
  // The backend allows one loader update at a time, globally, and refuses a
  // second. Offering the button anyway is a promise it cannot keep.
  const updateRunning = phase === 'running'

  useEffect(() => {
    load(config.id).catch(() => {
      /* recorded in the store as `error` */
    })
  }, [load, config.id, refreshKey])

  const list = usePopover()

  const installed = status?.installedVersion ?? config.loaderVersion
  const shown = versions.filter((v) => showBeta || v.stable)
  const hasBetas = versions.some((v) => !v.stable)
  const label = `${loaderLabel(status?.loader || config.loader)} version`
  // Builds are listed newest first, so an installed build under the latest
  // one is behind it.
  const latestAt = versions.findIndex((v) => v.latest)
  const behind = latestAt >= 0 && versions.findIndex((v) => v.version === installed) > latestAt

  return (
    <div className="flex flex-col gap-1.5">
      <div className="text-text-secondary flex items-center justify-between">
        {label}
        {hasBetas && status?.managed && (
          <span className="text-text-muted flex items-center gap-2">
            Show betas
            <Toggle label="Show betas" checked={showBeta} onChange={setShowBeta} />
          </span>
        )}
      </div>

      {/* An unmanaged loader says why in place of the list, so the panel never
          just shows an empty box. */}
      {status && !status.managed ? (
        <span className="text-text-muted">{status.reason}</span>
      ) : loading ? (
        <span className="text-text-muted">Checking for versions…</span>
      ) : error ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-danger min-w-0 flex-1">
            <FadeText>{error}</FadeText>
          </span>
          <Button size="sm" onClick={() => void load(config.id).catch(() => {})}>
            Try again
          </Button>
        </div>
      ) : shown.length === 0 ? (
        <span className="text-text-muted">
          No {showBeta ? '' : 'stable '}builds found for Minecraft{' '}
          {status?.mcVersion || config.mcVersion || '(unknown)'}.
        </span>
      ) : (
        <div
          className="relative"
          onKeyDown={(e) => {
            if (e.key !== 'Escape' || !list.open) return
            e.stopPropagation()
            list.close()
          }}
        >
          <button
            type="button"
            aria-label={label}
            aria-haspopup="true"
            aria-expanded={list.open}
            onClick={list.toggle}
            className={`${FIELD_CLASS} flex w-full cursor-pointer items-center gap-2 text-left`}
          >
            <span className="min-w-0">
              <FadeText>{installed || 'Not detected'}</FadeText>
            </span>
            {behind && <Tag>Update</Tag>}
            <span className="text-text-faint ml-auto flex shrink-0">
              <Icon icon={ChevronDown} size="xs" />
            </span>
          </button>
          <Popover open={list.open} onClose={list.close} width="100%" maxHeight={216} align="left">
            {/* The closed list stays mounted for its fade, so its buttons must not take focus. */}
            <div inert={!list.open}>
              {shown.map((v) => {
                const isInstalled = v.version === installed
                return (
                  <div
                    key={v.version}
                    className="hover:bg-hover flex items-center gap-3 px-3 py-1.5"
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="min-w-0">
                        <FadeText>{v.version}</FadeText>
                      </span>
                      {v.latest && <Tag>Latest</Tag>}
                      {!v.stable && <Tag tone="warning">Beta</Tag>}
                    </span>

                    {isInstalled ? (
                      <span className="text-accent shrink-0">Installed</span>
                    ) : (
                      <Button
                        size="sm"
                        onClick={() => {
                          list.close()
                          openUpdate(config, installed, v)
                        }}
                        disabled={updateRunning}
                      >
                        Update
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          </Popover>
        </div>
      )}

      {updateRunning && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-text-secondary">An update is already running.</span>
          <Button size="sm" variant="quiet" onClick={showDialog}>
            Show it
          </Button>
        </div>
      )}
    </div>
  )
}
