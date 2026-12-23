import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RunnerDialogs, RunnerStatus } from '../../../components/commands/CommandDialogs'
import { useCommandRunner } from '../../../components/commands/useCommandRunner'
import { Button } from '../../../components/ui/Button'
import { useIsPhone } from '../../../hooks/useIsPhone'
import { Inspector } from '../../../components/ui/Inspector'
import { Page, Panel, PanelBar } from '../../../components/ui/Panel'
import { TextInput } from '../../../components/ui/TextInput'
import { UnsavedChangesDialog } from '../../../components/UnsavedChangesDialog'
import { useDirtyGuard } from '../../../hooks/useDirtyGuard'
import { useSortable } from '../../../hooks/useSortable'
import {
  useCommandsStore,
  type CommandButton,
  type KommandsSavedCommand,
} from '../../../stores/useCommandsStore'
import { useUiStore } from '../../../stores/useUiStore'
import { AddCommandDialog } from './AddCommandDialog'
import { CommandCell } from './CommandCell'
import { CommandInspector } from './CommandInspector'
import { draftPatch, type Draft } from './draft'
import { KommandsDialog } from './KommandsDialog'

type Section = 'server' | 'own' | 'kommands'

const SECTIONS: { id: Section; label: string }[] = [
  { id: 'server', label: 'Server' },
  { id: 'own', label: 'Commands' },
  { id: 'kommands', label: 'From Kommands' },
]

function sectionOf(item: CommandButton): Section {
  if (item.link) return 'kommands'
  return item.kind === 'lifecycle' ? 'server' : 'own'
}

/**
 * The maximized Commands tile (docs/design/app/Commands.dc.html): the
 * commands in sections, the selected one in the inspector on the right.
 *
 * The list is one ordered array that the sections only split for display, so
 * a drag inside a section reorders the array and the other sections keep their
 * place. A command from Kommands is a button like any other: it sits in the
 * array where the user put it and follows its original.
 */
export function CommandLibrary({ serverId }: { serverId: string }) {
  const items = useCommandsStore((s) => s.items)
  const kommands = useCommandsStore((s) => s.kommands)
  const saved = useCommandsStore((s) => s.saved)
  const error = useCommandsStore((s) => s.error)
  const add = useCommandsStore((s) => s.add)
  const remove = useCommandsStore((s) => s.remove)
  const reorder = useCommandsStore((s) => s.reorder)
  const update = useCommandsStore((s) => s.update)
  const duplicate = useCommandsStore((s) => s.duplicate)
  const addLinked = useCommandsStore((s) => s.addLinked)
  const unlink = useCommandsStore((s) => s.unlink)
  const acknowledge = useCommandsStore((s) => s.acknowledge)
  const setCloseGuard = useUiStore((s) => s.setCloseGuard)
  const clearCloseGuard = useUiStore((s) => s.clearCloseGuard)

  const runner = useCommandRunner(serverId)
  const { lifecycle, modal, setModal } = runner

  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  // Cells are drag handles, and on a touch screen a drag is the list's scroll.
  const isPhone = useIsPhone()
  // Unsaved edits by command id, kept while another command is selected.
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [adding, setAdding] = useState(false)
  const [kommandsOpen, setKommandsOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const query = search.trim().toLowerCase()
  const visible = useMemo(
    () =>
      query
        ? items.filter(
            (it) =>
              it.label.toLowerCase().includes(query) || it.value.toLowerCase().includes(query),
          )
        : items,
    [items, query],
  )
  const selected = items.find((it) => it.id === selectedId) ?? items[0] ?? null

  const setDraft = (id: string, draft: Draft | null) =>
    setDrafts((prev) => {
      const { [id]: _dropped, ...rest } = prev
      return draft ? { ...rest, [id]: draft } : rest
    })

  const save = async (item: CommandButton, patch: Partial<CommandButton>) => {
    await update(item.id, patch).catch(console.error)
    setDraft(item.id, null)
  }

  // Closing the page or switching server with unsaved edits asks first, and
  // while a dialog is open the first press only closes the dialog. Read
  // through a ref so the guard is registered once for the life of the page.
  const open = useRef({ dirty: false, dialog: false })
  open.current = {
    dirty: Object.keys(drafts).length > 0,
    dialog: modal !== null || lifecycle.confirmAction !== null || adding || kommandsOpen,
  }
  const confirm = useDirtyGuard(() => open.current.dirty)
  const { hold } = confirm
  const { setConfirmAction } = lifecycle
  useEffect(() => {
    const guard = (proceed: () => void) => {
      if (open.current.dialog) {
        setModal(null)
        setConfirmAction(null)
        setAdding(false)
        setKommandsOpen(false)
        return true
      }
      if (!open.current.dirty) return false
      hold(proceed)
      return true
    }
    setCloseGuard(guard)
    return () => clearCloseGuard(guard)
  }, [setCloseGuard, clearCloseGuard, hold, setModal, setConfirmAction])

  const saveAll = async () => {
    setSaving(true)
    for (const item of items) {
      const draft = drafts[item.id]
      const patch = draft && draftPatch(item, draft)
      if (patch) await update(item.id, patch).catch(console.error)
    }
    setSaving(false)
    setDrafts({})
    confirm.proceed()
  }

  const onAdd = (item: CommandButton) => {
    void add(item).catch(console.error)
    setSelectedId(item.id)
  }
  const onAddLinked = (sc: KommandsSavedCommand) => void addLinked(sc).catch(console.error)

  // Dragging inside a search result would move a command to an index that
  // means something else in the full list.
  const canReorder = query === '' && !isPhone
  const move = useCallback(
    (from: CommandButton, to: CommandButton) =>
      void reorder(items.indexOf(from), items.indexOf(to)).catch(console.error),
    [items, reorder],
  )

  return (
    <Page>
      <Panel className="flex-1 overflow-hidden pb-2">
        <PanelBar title="Commands">
          <span className="text-text-muted mr-2">{items.length}</span>
          <TextInput
            label="Search commands"
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="phone:order-first phone:w-full w-[284px] shrink py-1.5!"
          />
          <div className="ml-auto flex shrink-0 gap-2">
            <Button onClick={() => setKommandsOpen(true)}>From Kommands</Button>
            <Button variant="accent" onClick={() => setAdding(true)}>
              Add command
            </Button>
          </div>
        </PanelBar>

        {error && (
          <div role="alert" className="text-danger px-3 pb-2">
            {error}
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-1.5">
          {visible.length === 0 && (
            <div className="text-text-muted px-3">
              {items.length === 0 ? 'No commands yet' : 'Nothing matches'}
            </div>
          )}
          {SECTIONS.map(({ id, label }) => {
            const members = visible.filter((it) => sectionOf(it) === id)
            return members.length === 0 ? null : (
              <CommandSection
                key={id}
                label={label}
                members={members}
                selectedId={selected?.id ?? null}
                canReorder={canReorder}
                onSelect={(id) => {
                  setSelectedId(id)
                  setDetailOpen(true)
                }}
                onMove={move}
              />
            )
          })}
        </div>

        <div className="shrink-0 px-3 empty:hidden">
          <RunnerStatus runner={runner} />
        </div>
      </Panel>

      {selected ? (
        <CommandInspector
          key={selected.id}
          item={selected}
          draft={drafts[selected.id]}
          locked={runner.locked(selected)}
          onDraft={(draft) => setDraft(selected.id, draft)}
          onSave={(patch) => void save(selected, patch)}
          onRun={() => runner.run(selected)}
          onRemove={() => {
            setDraft(selected.id, null)
            void remove(selected.id).catch(console.error)
          }}
          onDuplicate={() => void duplicate(selected.id).catch(console.error)}
          onAcknowledge={() => void acknowledge(selected.id).catch(console.error)}
          onUnlink={() => void unlink(selected.id).catch(console.error)}
          detail={{
            open: detailOpen && selected.id === selectedId,
            label: selected.label,
            onBack: () => setDetailOpen(false),
          }}
        />
      ) : (
        <Inspector detail={{ open: false, label: '', onBack: () => {} }}>{null}</Inspector>
      )}

      <AddCommandDialog open={adding} onClose={() => setAdding(false)} onAdd={onAdd} />
      <KommandsDialog
        open={kommandsOpen}
        onClose={() => setKommandsOpen(false)}
        status={kommands}
        saved={saved}
        items={items}
        onAdd={onAddLinked}
      />
      <RunnerDialogs runner={runner} />
      <UnsavedChangesDialog
        open={confirm.pending}
        saving={saving}
        onCancel={confirm.cancel}
        onDiscard={() => {
          setDrafts({})
          confirm.proceed()
        }}
        onSaveAndContinue={() => void saveAll()}
      />
    </Page>
  )
}

interface CommandSectionProps {
  label: string
  members: CommandButton[]
  selectedId: string | null
  canReorder: boolean
  onSelect: (id: string) => void
  onMove: (from: CommandButton, to: CommandButton) => void
}

function CommandSection({
  label,
  members,
  selectedId,
  canReorder,
  onSelect,
  onMove,
}: CommandSectionProps) {
  const sortable = useSortable({
    count: members.length,
    axis: 'grid',
    disabled: !canReorder,
    onMove: (from, to) => onMove(members[from], members[to]),
  })
  return (
    <div className="flex flex-col gap-2">
      <span className="text-text-muted pl-3">{label}</span>
      {/* On a phone a section is a list of rows, like every other list there. */}
      <div className="phone:grid-cols-1 phone:gap-0 grid grid-cols-4 gap-1.5 max-xl:grid-cols-3">
        {members.map((item, i) => (
          <CommandCell
            key={item.id}
            item={item}
            selected={item.id === selectedId}
            lift={sortable.drag?.from === i ? { dx: sortable.drag.dx, dy: sortable.drag.dy } : null}
            shift={sortable.shift(i)}
            cellRef={sortable.rowRef(i)}
            handleProps={sortable.handleProps(i)}
            onSelect={() => onSelect(item.id)}
          />
        ))}
      </div>
    </div>
  )
}
