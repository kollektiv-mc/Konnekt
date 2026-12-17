import { Icon } from '../../components/ui/Icon'
import { ExternalLink } from '../../lib/icons'
import { Tooltip } from '../../components/ui/Tooltip'
import { MANUAL_DOWNLOAD_REASON, openPage } from './manualDownload'

interface Props {
  url: string
  label?: string
  className?: string
}

export function ManualDownloadLink({
  url,
  label = 'Download on CurseForge',
  className = '',
}: Props) {
  return (
    <Tooltip text={MANUAL_DOWNLOAD_REASON}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          openPage(url)
        }}
        className={`text-text-secondary hover:text-text-primary inline-flex cursor-pointer items-center gap-1 bg-transparent p-0 transition-colors ${className}`}
      >
        {label}
        <Icon icon={ExternalLink} size="xs" />
      </button>
    </Tooltip>
  )
}
