import { useState, useMemo } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { json } from '@codemirror/lang-json'
import { yaml } from '@codemirror/lang-yaml'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { ConfigFile } from '../../types'
import { ConfigForm } from './form/ConfigForm'
import { yamlIsFormSafe } from './form/parseYaml'
import { tomlIsFormSafe } from './form/parseToml'
import { parseProblem } from './form/parseProblem'
import { Button } from '../../components/ui/Button'
import { FadeText } from '../../components/ui/FadeText'
import { Panel } from '../../components/ui/Panel'
import { Segmented } from '../../components/ui/Segmented'
import { countChanges } from './countChanges'

function langExtension(format: ConfigFile['format']): Extension[] {
  switch (format) {
    case 'json':
    case 'json5':
      return [json()]
    case 'yaml':
      return [yaml()]
    default:
      return []
  }
}

const appTheme = EditorView.theme({
  // The dark base theme paints its own ground; the panel's canvas block shows through instead.
  '&.cm-editor': { backgroundColor: 'transparent !important', height: '100%' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', fontSize: '12px', overflow: 'auto' },
  '.cm-content': { padding: '8px 0' },
  '.cm-gutters': {
    backgroundColor: 'transparent !important',
    border: 'none',
    color: 'var(--text-faint)',
  },
  '.cm-activeLineGutter': { background: 'transparent' },
  '.cm-activeLine': { backgroundColor: 'var(--hover-surface) !important' },
  '.cm-cursor': { borderLeftColor: 'var(--text-primary)' },
  '.cm-selectionBackground': { background: 'var(--active-surface) !important' },
})

const FORMAT_LABELS: Record<string, string> = {
  properties: '.properties',
  yaml: 'YAML',
  json: 'JSON',
  json5: 'JSON5',
  toml: 'TOML',
  text: 'text',
}

// Past this many characters a file opens in the raw editor only. The form
// renders every field as live inputs, with no windowing: a 10 MB JSON object
// came to about 100,000 elements and a 10 MB textarea, kept the main thread
// busy for as long as it was open, and stayed mounted under the faded-out
// panel for most of a minute after closing (#767). CodeMirror renders only the
// lines in view, so the raw editor holds the same file at about 2,000 nodes.
// Measured on dense JSON in Chromium: 128 KB of fields opened in under a
// second and sat idle, 256 KB took 2.4 s, 512 KB never went idle.
export const FORM_MAX_CHARS = 128 * 1024

// Whether the form can render this text at all. The size cap is separate: it is
// decided once per opened file, not on every keystroke.
function formParses(format: string, content: string): boolean {
  if (format === 'properties') return true
  if (format === 'yaml') return yamlIsFormSafe(content)
  if (format === 'json') {
    try {
      const v = JSON.parse(content)
      return v !== null && typeof v === 'object' && !Array.isArray(v)
    } catch {
      return false
    }
  }
  if (format === 'toml') return tomlIsFormSafe(content)
  return false
}

const VIEW_OPTIONS = [
  { value: 'form' as const, label: 'Form' },
  { value: 'raw' as const, label: 'File' },
]

interface Props {
  file: ConfigFile | null
  content: string
  /** The file as opened, to count and mark what changed. */
  original: string
  onChange: (val: string) => void
  isDirty: boolean
  loading: boolean
  saving: boolean
  saveError: string | null
  isRunning: boolean
  onSave: () => void
  onRevert: () => void
  onRestart: () => void
}

export function EditorPanel({
  file,
  content,
  original,
  onChange,
  isDirty,
  loading,
  saving,
  saveError,
  isRunning,
  onSave,
  onRevert,
  onRestart,
}: Props) {
  // Each of these parses the whole text, so once per change of it rather than
  // once per render: the tile re-renders for reasons that leave the file alone.
  const format = file?.format
  const parses = useMemo(() => (format ? formParses(format, content) : false), [format, content])
  const problem = useMemo(
    () => (format && !loading ? parseProblem(format, content) : null),
    [format, content, loading],
  )
  const changes = useMemo(() => countChanges(original, content), [original, content])

  // What the user chose and whether the file was over the size cap when it
  // finished loading, both belonging to one file. They are reset during render
  // when another file is opened rather than in an effect, and `content` arrives
  // together with `loading` turning false, so the size is measured on the text
  // as loaded: typing past the cap later does not leave the form view.
  const [view, setView] = useState<{ relPath: string | null; mode: 'form' | 'raw'; big: boolean }>({
    relPath: null,
    mode: 'form',
    big: false,
  })
  const loadedPath = file && !loading ? file.relPath : null
  if (!file && view.relPath !== null) {
    setView({ relPath: null, mode: 'form', big: false })
  } else if (loadedPath !== null && view.relPath !== loadedPath) {
    setView({ relPath: loadedPath, mode: 'form', big: content.length > FORM_MAX_CHARS })
  }

  // The choice is state and the shown mode is derived: text that stops parsing
  // shows raw without forgetting the choice, and parsing again does not undo a
  // switch to raw.
  const canForm = parses && !view.big
  const viewMode = canForm ? view.mode : 'raw'
  const setViewMode = (mode: 'form' | 'raw') => setView((v) => ({ ...v, mode }))

  // lazy-panel-in: CodeMirror is a Suspense chunk, so the editor lands in one
  // frame: fade it in rather than snapping it into the empty pane (style.css).
  // Both return paths carry it so switching between them does not restart it.
  if (!file) {
    return (
      <Panel className="lazy-panel-in flex-1 items-center justify-center">
        <span className="text-text-muted">Select a file to edit</span>
      </Panel>
    )
  }

  return (
    <Panel className="lazy-panel-in flex-1 px-6 pb-2 max-sm:px-4">
      {/* As tall as puts the file name 24px from the top, the pane's inset from
          the left. On a phone the top bar names the file and the row wraps. */}
      <div className="flex h-[66px] shrink-0 items-center gap-4.5 max-sm:h-auto max-sm:flex-wrap max-sm:gap-3 max-sm:py-3">
        <h2 className="m-0 min-w-0 text-sm font-semibold max-sm:hidden">
          <FadeText>{file.relPath}</FadeText>
        </h2>
        {canForm ? (
          <Segmented options={VIEW_OPTIONS} value={viewMode} onChange={setViewMode} label="View" />
        ) : (
          <span className="text-text-muted shrink-0">Raw only</span>
        )}
        <span className="text-text-secondary ml-auto flex shrink-0 items-center gap-3 whitespace-nowrap">
          {isDirty && isRunning && <span className="text-warning">Applies after restart</span>}
          {isDirty && `${changes} unsaved ${changes === 1 ? 'change' : 'changes'}`}
        </span>
        {isDirty && isRunning && <Button onClick={onRestart}>Restart</Button>}
        {isDirty && <Button onClick={onRevert}>Discard</Button>}
        <Button variant="accent" onClick={onSave} disabled={!isDirty || saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>

      {saveError && (
        <div role="alert" className="bg-danger/10 text-danger mb-2 shrink-0 px-3 py-2 break-words">
          {saveError}
        </div>
      )}

      {problem && (
        <div role="alert" className="bg-warning/10 text-warning mb-2 shrink-0 px-3 py-2">
          Not valid {FORMAT_LABELS[file.format] ?? file.format} ({problem}). A mod that cannot read
          its config may replace it with defaults on the next start.
        </div>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-text-muted">Loading…</span>
          </div>
        )}

        {!loading && viewMode === 'form' && (
          <ConfigForm
            format={file.format}
            content={content}
            original={original}
            onChange={onChange}
          />
        )}

        {!loading && viewMode === 'raw' && (
          <div className="bg-canvas h-full">
            <CodeMirror
              value={content}
              onChange={onChange}
              extensions={[...langExtension(file.format), appTheme]}
              theme="dark"
              height="100%"
              // eslint-disable-next-line no-restricted-syntax -- @uiw/react-codemirror's own style prop, not a plain DOM element
              style={{ height: '100%' }}
              basicSetup={{
                lineNumbers: true,
                highlightActiveLine: true,
                highlightActiveLineGutter: false,
                foldGutter: false,
                dropCursor: false,
                allowMultipleSelections: false,
                indentOnInput: true,
                bracketMatching: true,
                closeBrackets: true,
                autocompletion: false,
                rectangularSelection: false,
                crosshairCursor: false,
                searchKeymap: true,
              }}
            />
          </div>
        )}
      </div>
    </Panel>
  )
}
