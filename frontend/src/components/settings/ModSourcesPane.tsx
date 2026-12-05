import { useCallback, useEffect, useState } from 'react'
import {
  ModClearCurseForgeKey,
  ModCurseForgeStatus,
  ModSetCurseForgeKey,
} from '../../../wailsjs/go/main/App'
import type { models } from '../../../wailsjs/go/models'
import { BrowserOpenURL } from '../../../wailsjs/runtime/runtime'
import { errMsg, readOr } from '../../lib/ipc'
import { Button } from '../ui/Button'
import { TextInput } from '../ui/TextInput'
import { SettingRow } from '../ui/SettingRow'

// CurseForge's own page on applying for an API key.
const KEY_HELP_URL =
  // aislop-ignore-next-line ai-slop/hardcoded-url -- the canonical help page, opened in the system browser
  'https://support.curseforge.com/support/solutions/articles/9000208346-about-the-curseforge-api-and-how-to-apply-for-a-key'

function statusNote(status: models.CurseForgeStatus | null): string {
  if (!status) return 'Not set'
  if (status.keySet) return 'Set'
  if (status.builtIn) return 'Using Konnekt’s key'
  return 'Not set'
}

/**
 * The CurseForge API key. Typed here and handed to Go, which checks it
 * against CurseForge before saving: it is never read back, never pre-filled,
 * and cleared from the field the moment a save lands. Host-only, like a
 * bucket's credential: a browser on Remote Access cannot reach either call.
 */
export function ModSourcesPane() {
  const [status, setStatus] = useState<models.CurseForgeStatus | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setStatus(await readOr(() => ModCurseForgeStatus(), null))
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const run = async (call: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await call()
      await load()
    } catch (e: unknown) {
      setError(errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const onSave = () =>
    run(async () => {
      await ModSetCurseForgeKey(key)
      setKey('')
    })

  const onRemove = () => run(() => ModClearCurseForgeKey())

  return (
    <div className="flex max-w-xl flex-col items-start gap-6">
      <SettingRow label="CurseForge API key" note={statusNote(status)}>
        <form
          className="flex w-full items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (key.trim() && !busy) void onSave()
          }}
        >
          <TextInput
            type="password"
            autoComplete="off"
            label="CurseForge API key"
            placeholder={status?.keySet ? 'Paste a new key to replace it' : 'Paste your key'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className="flex-1"
          />
          <Button type="submit" disabled={busy || !key.trim()}>
            {busy ? 'Checking…' : 'Save'}
          </Button>
          {status?.keySet && (
            <Button variant="danger" disabled={busy} onClick={onRemove}>
              Remove
            </Button>
          )}
        </form>
        {error && (
          <p role="alert" className="text-danger m-0 text-xs break-words">
            {error}
          </p>
        )}
      </SettingRow>
      <Button
        onClick={() => {
          try {
            BrowserOpenURL(KEY_HELP_URL)
          } catch {
            /* non-Wails context (e.g. pnpm dev preview) */
          }
        }}
      >
        How to get a key
      </Button>
    </div>
  )
}
