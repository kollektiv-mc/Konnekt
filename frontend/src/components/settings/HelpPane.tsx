import { useState } from 'react'
import { GetLogTail } from '../../../wailsjs/go/main/App'
import { BrowserOpenURL } from '../../../wailsjs/runtime/runtime'
import { bugReportUrl } from '../../lib/bugReport'
import { DOCS_URL } from '../../lib/docs'
import { isRemoteBrowser } from '../../lib/ipc'
import { Button } from '../ui/Button'
import { ListRow, SettingGroup } from '../ui/SettingRow'
import { CopyButton } from './CopyButton'

function open(url: string) {
  try {
    BrowserOpenURL(url)
  } catch {
    /* non-Wails context */
  }
}

export function HelpPane({ version }: { version: string | null }) {
  const [copyError, setCopyError] = useState<string | null>(null)

  return (
    <div className="max-w-md">
      <SettingGroup>
        <ListRow label="Docs">
          <Button onClick={() => open(DOCS_URL)}>Open</Button>
        </ListRow>
        <ListRow label="Report an issue">
          <Button onClick={() => open(bugReportUrl(version))}>Open</Button>
        </ListRow>
        {/* GetLogTail is desktop-only: the log names remote callers. */}
        {!isRemoteBrowser() && (
          <ListRow label="Konnekt log" sub={copyError ?? undefined}>
            <CopyButton text={GetLogTail} onResult={setCopyError} />
          </ListRow>
        )}
      </SettingGroup>
    </div>
  )
}
