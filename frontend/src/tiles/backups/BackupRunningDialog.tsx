import { Button } from '../../components/ui/Button'
import { Dialog, DialogActions } from '../../components/ui/Dialog'

interface Props {
  open: boolean
  onBackUpNow: () => void
  onStopAndBackUp: () => void
  onCancel: () => void
}

export function BackupRunningDialog({ open, onBackUpNow, onStopAndBackUp, onCancel }: Props) {
  return (
    <Dialog open={open} onClose={onCancel} title="Server is running" size="sm">
      <p className="text-text-secondary m-0">
        Back up now and saves are flushed first, or stop the server cleanly before backing up.
      </p>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button onClick={onStopAndBackUp}>Stop server &amp; back up</Button>
        <Button onClick={onBackUpNow}>Back up now</Button>
      </DialogActions>
    </Dialog>
  )
}
