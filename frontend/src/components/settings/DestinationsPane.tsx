import { useEffect, useState } from 'react'
import { useDestinationsStore } from '../../stores/useDestinationsStore'
import type { Destination, DestinationTestResult } from '../../stores/useDestinationsStore'
import { SnapshotLinkRow } from './SnapshotLinkRow'
import { Button } from '../ui/Button'
import { FormField } from '../ui/FormField'
import { TextInput } from '../ui/TextInput'
import { ListRow, SettingGroup } from '../ui/SettingRow'
import { Tag } from '../ui/Tag'

/** A blank form. The region is what Cloudflare R2 wants; any other S3 store says its own. */
const BLANK: Destination = {
  id: '',
  name: '',
  endpoint: '',
  region: 'auto',
  bucket: '',
  prefix: '',
  publicBaseUrl: '',
  accessKeyId: '',
  secretSet: false,
  privateLink: false,
}

function TestVerdict({ result }: { result: DestinationTestResult }) {
  return (
    <p role="status" className={`m-0 text-xs ${result.ok ? 'text-text-secondary' : 'text-danger'}`}>
      {result.message}
    </p>
  )
}

interface EditorProps {
  initial: Destination
  onClose: () => void
}

/**
 * One destination's form. The secret is its own piece of state, typed here and
 * handed to the store as a separate argument: it is never part of the
 * destination object, never pre-filled, and cleared the moment a save lands.
 */
function DestinationEditor({ initial, onClose }: EditorProps) {
  const { save, remove, test } = useDestinationsStore()
  const [draft, setDraft] = useState<Destination>(initial)
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [verdict, setVerdict] = useState<DestinationTestResult | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const isNew = initial.id === ''

  const set = (patch: Partial<Destination>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setVerdict(null)
  }

  // A refusal is recorded in the store's `error`, shown in the pane's banner, so
  // the catch only keeps the rejection from going unhandled and the form open.
  const run = async (call: () => Promise<void>) => {
    setBusy(true)
    try {
      await call()
    } catch {
      /* shown in the banner */
    } finally {
      setBusy(false)
    }
  }

  const onSave = () =>
    run(async () => {
      await save(draft, secret)
      setSecret('')
      onClose()
    })

  const onTest = () =>
    run(async () => {
      setVerdict(await test(draft, secret))
    })

  const onDelete = () =>
    run(async () => {
      await remove(draft.id)
      setSecret('')
      onClose()
    })

  const needsSecret = !draft.secretSet && secret === ''
  const incomplete =
    draft.name.trim() === '' ||
    draft.endpoint.trim() === '' ||
    draft.bucket.trim() === '' ||
    draft.accessKeyId.trim() === ''

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <FormField label="Name">
          <TextInput
            label="Name"
            value={draft.name}
            disabled={busy}
            onChange={(e) => set({ name: e.target.value })}
          />
        </FormField>
        <FormField label="Endpoint">
          <TextInput
            label="Endpoint"
            placeholder="https://<account>.r2.cloudflarestorage.com"
            value={draft.endpoint}
            disabled={busy}
            onChange={(e) => set({ endpoint: e.target.value })}
          />
        </FormField>
        <FormField label="Region">
          <TextInput
            label="Region"
            value={draft.region}
            disabled={busy}
            onChange={(e) => set({ region: e.target.value })}
          />
        </FormField>
        <FormField label="Bucket">
          <TextInput
            label="Bucket"
            value={draft.bucket}
            disabled={busy}
            onChange={(e) => set({ bucket: e.target.value })}
          />
        </FormField>
        <FormField label="Prefix">
          <TextInput
            label="Prefix"
            placeholder="Optional"
            value={draft.prefix}
            disabled={busy}
            onChange={(e) => set({ prefix: e.target.value })}
          />
        </FormField>
        <FormField label="Public base URL">
          <TextInput
            label="Public base URL"
            placeholder="https://files.example.com"
            value={draft.publicBaseUrl}
            disabled={busy}
            onChange={(e) => set({ publicBaseUrl: e.target.value })}
          />
        </FormField>
        <FormField label="Access key ID">
          <TextInput
            label="Access key ID"
            autoComplete="off"
            value={draft.accessKeyId}
            disabled={busy}
            onChange={(e) => set({ accessKeyId: e.target.value })}
          />
        </FormField>
        <FormField label="Secret access key">
          <TextInput
            type="password"
            autoComplete="new-password"
            label="Secret access key"
            placeholder={draft.secretSet ? 'Saved' : ''}
            value={secret}
            disabled={busy}
            onChange={(e) => {
              setSecret(e.target.value)
              setVerdict(null)
            }}
          />
          {draft.secretSet && (
            <span className="text-text-muted text-xs">
              A secret is saved. Leave this blank to keep it.
            </span>
          )}
        </FormField>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button disabled={busy || incomplete || needsSecret} onClick={() => void onSave()}>
          Save
        </Button>
        <Button disabled={busy || incomplete || needsSecret} onClick={() => void onTest()}>
          Test
        </Button>
        <Button variant="quiet" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        {!isNew &&
          (confirmingDelete ? (
            <span className="ml-auto flex items-center gap-2">
              <span className="text-text-muted text-xs">
                Delete this destination and its secret?
              </span>
              <Button variant="danger" disabled={busy} onClick={() => void onDelete()}>
                Confirm delete
              </Button>
              <Button variant="quiet" disabled={busy} onClick={() => setConfirmingDelete(false)}>
                Keep
              </Button>
            </span>
          ) : (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => setConfirmingDelete(true)}
              className="ml-auto"
            >
              Delete
            </Button>
          ))}
      </div>
      {verdict && <TestVerdict result={verdict} />}
    </div>
  )
}

export function DestinationsPane() {
  const { destinations, loaded, loading, error, refresh } = useDestinationsStore()
  // The id being edited, '' for a new one, null for none. Keyed so switching
  // destinations remounts the form with a clean secret field.
  const [editing, setEditing] = useState<string | null>(null)

  useEffect(() => {
    void refresh()
  }, [refresh])

  const current =
    editing === null ? null : editing === '' ? BLANK : destinations.find((d) => d.id === editing)

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {error && (
        <div role="alert" className="text-danger bg-danger/10 px-3 py-2 text-xs">
          Couldn&apos;t do that: {error}
        </div>
      )}

      {loaded && destinations.length === 0 && editing === null && (
        <p className="text-text-muted m-0">No destination yet.</p>
      )}

      {destinations.map((d) =>
        editing === d.id && current ? (
          <DestinationEditor key={d.id} initial={current} onClose={() => setEditing(null)} />
        ) : (
          <SettingGroup key={d.id}>
            <ListRow
              label={
                <span className="flex items-center gap-2">
                  {d.name}
                  {d.secretSet && <Tag>Secret saved</Tag>}
                </span>
              }
              sub={`${d.bucket} at ${d.endpoint}`}
            >
              <Button
                disabled={loading}
                onClick={() => setEditing(d.id)}
                aria-label={`Edit ${d.name}`}
              >
                Edit
              </Button>
            </ListRow>
            <SnapshotLinkRow destination={d} />
          </SettingGroup>
        ),
      )}

      {editing === '' && current && (
        <DestinationEditor key="new" initial={current} onClose={() => setEditing(null)} />
      )}

      {editing === null && (
        <Button onClick={() => setEditing('')} className="self-start">
          Add destination
        </Button>
      )}
    </div>
  )
}
