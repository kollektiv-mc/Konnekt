import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { BrowseJarFile, BrowseDirectory, InspectServerFile } from '../../../wailsjs/go/main/App'
import { useInstallStore } from '../../stores/useInstallStore'
import { useServerConfigStore } from '../../stores/useServerConfigStore'
import { useHostStore } from '../../stores/useHostStore'
import {
  baseOf,
  dirOf,
  heapAdvice,
  isLaunchScript,
  mergeRamIntoArgs,
  parseRamFromArgs,
} from '../../lib/serverForm'
import { LOADER_LABELS } from '../../lib/loaders'
import { isRemoteBrowser } from '../../lib/ipc'
import { Button } from '../ui/Button'
import { Combobox } from '../ui/Combobox'
import { DialogActions } from '../ui/Dialog'
import { FormField } from '../ui/FormField'
import { Icon } from '../ui/Icon'
import { TextInput } from '../ui/TextInput'
import { ChevronDown, ChevronRight } from '../../lib/icons'
import type { InstallResult } from '../ServerInstallModal'
import type { ServerConfig } from '../../types'

// The loader list, with detection first. A themed Combobox rather than a native
// <select>: webkit2gtk draws a <select> popup with the GTK theme, so on Linux
// this one opened a white list over the dark modal (#369), the same defect
// #160 fixed in the scheduler panel.
//
// The empty value is load-bearing: it is what the detection path reads, so
// "Detect automatically" writes an empty loader rather than a sentinel.
const LOADER_OPTIONS = [
  { value: '', label: 'Detect automatically' },
  ...Object.entries(LOADER_LABELS).map(([value, label]) => ({ value, label })),
]

interface FormState {
  name: string
  jarPath: string
  workingDir: string
  jvmArgs: string // canonical full expression, always kept in sync
  minRam: string
  maxRam: string
  // Both empty means "let the backend work it out". They are editable because
  // detection can be wrong, and when it is, every Modrinth query in the mods
  // tile is filtered by the wrong pair with nothing on screen to say so.
  loader: string
  mcVersion: string
}

const emptyForm: FormState = {
  name: '',
  jarPath: '',
  workingDir: '',
  jvmArgs: '-Xms512M -Xmx2G',
  minRam: '512M',
  maxRam: '2G',
  loader: '',
  mcVersion: '',
}

function configToForm(cfg: ServerConfig): FormState {
  const jvmArgs = cfg.jvmArgs.join(' ')
  const { minRam, maxRam } = parseRamFromArgs(jvmArgs)
  return {
    name: cfg.name,
    jarPath: cfg.jarPath,
    workingDir: cfg.workingDir,
    jvmArgs,
    minRam,
    maxRam,
    loader: cfg.loader,
    mcVersion: cfg.mcVersion,
  }
}

interface Props {
  /** The server being edited, or null to add a new one. */
  config: ServerConfig | null
  /** A just-finished install, whose values outrank both the form and the store. */
  installed: InstallResult | null
  onSaved: (cfg: ServerConfig) => void
  onCancel: () => void
  /** Raises the disconnect confirm; only an existing server has one. */
  onDisconnect?: () => void
  /** The label of the main button; adding says so. */
  submitLabel: string
  /** What the manager shows about an existing server, in a column right of the fields. */
  children?: ReactNode
}

/**
 * The one server editor, as the Add server board draws it. It owns the
 * dialog's buttons because Save needs the form's state.
 *
 * Two behaviours worth keeping: a refused save leaves the editor open (see
 * `submit`), and picking an installer jar raises the installer rather than
 * saving it.
 */
export function ServerEditForm({
  config,
  installed,
  onSaved,
  onCancel,
  onDisconnect,
  submitLabel,
  children,
}: Props) {
  const saveConfig = useServerConfigStore((s) => s.saveConfig)
  const storeError = useServerConfigStore((s) => s.error)
  const configs = useServerConfigStore((s) => s.configs)
  const openInstaller = useInstallStore((s) => s.openFor)
  const physicalMemoryMB = useHostStore((s) => s.physicalMemoryMB)
  const loadPhysicalMemory = useHostStore((s) => s.loadPhysicalMemory)
  // The manager keys this component by server, so the form is seeded once and
  // never has to follow a changing `config`.
  const [form, setForm] = useState<FormState>(config ? configToForm(config) : emptyForm)
  const [advancedMode, setAdvancedMode] = useState(
    config ? config.jvmArgs.some((a) => !a.startsWith('-Xms') && !a.startsWith('-Xmx')) : false,
  )
  const [tried, setTried] = useState(false)

  // Installed RAM, for the heap advice under the fields. Read once per run.
  useEffect(() => {
    void loadPhysicalMemory()
  }, [loadPhysicalMemory])

  // A finished install knows where it put the server; the jar path is cleared
  // because a modern NeoForge/Forge install has no runnable jar.
  useEffect(() => {
    if (!installed) return
    setForm((f) => ({
      ...f,
      jarPath: '',
      workingDir: installed.targetDir,
      loader: installed.loader || f.loader,
      mcVersion: installed.mcVersion || f.mcVersion,
    }))
  }, [installed])

  // The Minecraft versions the user already runs. There is no catalogue to
  // offer, and the field takes any text.
  const mcOptions = useMemo(
    () =>
      [...new Set(configs.map((c) => c.mcVersion).filter(Boolean))].map((v) => ({
        value: v,
        label: v,
      })),
    [configs],
  )

  const toggleAdvanced = () => {
    if (!advancedMode) {
      // simple → advanced: merge current min/max into the expression first
      setForm((f) => ({ ...f, jvmArgs: mergeRamIntoArgs(f.jvmArgs, f.minRam, f.maxRam) }))
    } else {
      // advanced → simple: parse min/max out of the raw expression
      setForm((f) => ({ ...f, ...parseRamFromArgs(f.jvmArgs) }))
    }
    setAdvancedMode((v) => !v)
  }

  // An unnamed install would fail the guard silently; name it after the folder.
  const name = form.name.trim() || (installed ? baseOf(installed.targetDir) : '')

  // Returns null when the form is too incomplete to save.
  const buildConfig = (): ServerConfig | null => {
    const jarPath = form.jarPath.trim()
    const workingDir = form.workingDir.trim()
    // A NeoForge/Forge install has no runnable jar — the working dir is what the
    // backend resolves the launch from, so only it and the name are required.
    if (!name || !workingDir) return null

    const finalArgs = advancedMode
      ? form.jvmArgs
      : mergeRamIntoArgs(form.jvmArgs, form.minRam, form.maxRam)
    const jvmArgs = finalArgs.trim() ? finalArgs.trim().split(/\s+/) : []

    // A fresh install knows exactly what it laid down; prefer that over both
    // the stored value and later log-based detection.
    const fromInstall = installed?.targetDir === workingDir ? installed : null
    return {
      id: config?.id ?? crypto.randomUUID(),
      name,
      jarPath,
      jvmArgs,
      workingDir,
      // The form wins over the stored value: it is where an override is typed,
      // and it is seeded from the stored value anyway. A fresh install still
      // outranks both, since it knows exactly what it laid down.
      mcVersion: fromInstall?.mcVersion || form.mcVersion.trim(),
      loader: fromInstall?.loader || form.loader,
      loaderVersion: fromInstall?.loaderVersion || (config?.loaderVersion ?? ''),
    }
  }

  // A refused write leaves the editor open with the store's message under it.
  // Closing it would show the edit as saved and lose it: the form holds the
  // working directory and the JVM args, and nothing else in the app carries a
  // copy.
  const submit = async () => {
    setTried(true)
    const cfg = buildConfig()
    if (!cfg) return
    try {
      await saveConfig(cfg)
    } catch {
      return
    }
    onSaved(cfg)
  }

  const browseJar = async () => {
    const path = await BrowseJarFile().catch(() => '')
    if (!path) return

    // A Forge/NeoForge download is an installer, not a server — running it with
    // -jar would start the installer. Offer to install instead.
    const info = await InspectServerFile(path).catch(() => null)
    if (info?.isInstaller) {
      openInstaller(
        {
          jarPath: path,
          loader: info.loader,
          version: info.version,
          mcVersion: info.mcVersion,
        },
        form.workingDir,
      )
      return
    }

    // Picking run.sh/run.bat only tells us where the install is — the backend
    // resolves the launch from the directory, so leave the jar path empty.
    setForm((f) => ({
      ...f,
      jarPath: isLaunchScript(path) ? '' : path,
      workingDir: dirOf(path),
    }))
  }

  const browseDir = async () => {
    const path = await BrowseDirectory().catch(() => '')
    if (path) setForm((f) => ({ ...f, workingDir: path }))
  }

  // Browse routes an installer to the install flow; a typed or pasted path used
  // to skip that check entirely and be saved as the server file. That is how an
  // installer jar ends up in the config, and reading one as a server yields a
  // loader profile name ("neoforge-21.1.233") where a Minecraft version belongs.
  // Checked on blur rather than per keystroke: this opens a zip.
  const checkTypedJar = async () => {
    const path = form.jarPath.trim()
    if (!path || path === config?.jarPath) return

    const info = await InspectServerFile(path).catch(() => null)
    if (!info?.isInstaller) return

    setForm((f) => ({ ...f, jarPath: '', workingDir: f.workingDir || dirOf(path) }))
    openInstaller(
      { jarPath: path, loader: info.loader, version: info.version, mcVersion: info.mcVersion },
      form.workingDir || dirOf(path),
    )
  }

  // Advisory only: it never touches what submit saves. In advanced mode the
  // heap is whatever -Xmx the expression carries.
  const advice = heapAdvice(
    advancedMode ? parseRamFromArgs(form.jvmArgs).maxRam : form.maxRam,
    physicalMemoryMB,
  )
  const shownRam = advancedMode ? parseRamFromArgs(form.jvmArgs) : form
  const problem =
    tried && !name
      ? 'Enter a name.'
      : tried && !form.workingDir.trim()
        ? 'Enter a working directory.'
        : storeError

  const fields = (
    <>
      <FormField label="Name">
        <TextInput
          label="Name"
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          placeholder="My server"
        />
      </FormField>

      <FormField label="Launch file">
        <div className="flex gap-1.5">
          <TextInput
            label="Launch file"
            className="flex-1"
            value={form.jarPath}
            onChange={(e) => {
              const val = e.target.value
              setForm((f) => ({ ...f, jarPath: val, workingDir: f.workingDir || dirOf(val) }))
            }}
            onBlur={checkTypedJar}
            placeholder="Server jar or run script"
          />
          {/* A native dialog on the desktop: not callable from a remote browser. */}
          {!isRemoteBrowser() && (
            <Button onClick={browseJar} aria-label="Browse launch file">
              Browse
            </Button>
          )}
        </div>
      </FormField>

      {/* Left alone, loader and version are detected from the install. They are
          here because when detection is wrong there is otherwise no way to tell,
          and no way to correct it: the pair filters every mod search and version
          list. */}
      <div className="grid grid-cols-2 gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-text-secondary">Loader</span>
          <Combobox
            value={form.loader}
            onChange={(loader) => setForm((f) => ({ ...f, loader }))}
            options={LOADER_OPTIONS}
            ariaLabel="Loader"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-text-secondary">Minecraft</span>
          <Combobox
            freeText
            value={form.mcVersion}
            onChange={(mcVersion) => setForm((f) => ({ ...f, mcVersion }))}
            options={mcOptions}
            placeholder="Detected"
            ariaLabel="Minecraft"
          />
        </div>
        <FormField label="Min RAM">
          <TextInput
            label="Min RAM"
            value={shownRam.minRam}
            onChange={(e) => setForm((f) => ({ ...f, minRam: e.target.value }))}
            disabled={advancedMode}
            placeholder="512M"
          />
        </FormField>
        <FormField label="Max RAM">
          <TextInput
            label="Max RAM"
            value={shownRam.maxRam}
            onChange={(e) => setForm((f) => ({ ...f, maxRam: e.target.value }))}
            disabled={advancedMode}
            placeholder="2G"
          />
        </FormField>
      </div>

      {advice && (
        <p
          role="status"
          className={`${advice.level === 'strong' ? 'text-danger' : 'text-warning'} m-0 -mt-2 text-xs`}
        >
          {advice.message}
        </p>
      )}

      <FormField label="Working directory">
        <div className="flex gap-1.5">
          <TextInput
            label="Working directory"
            className="flex-1"
            value={form.workingDir}
            onChange={(e) => setForm((f) => ({ ...f, workingDir: e.target.value }))}
            placeholder="Install folder"
          />
          {!isRemoteBrowser() && (
            <Button onClick={browseDir} aria-label="Browse working directory">
              Browse
            </Button>
          )}
        </div>
      </FormField>

      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={toggleAdvanced}
          aria-expanded={advancedMode}
          className="text-text-secondary duration-fast hover:text-text-primary flex cursor-pointer items-center gap-1 self-start transition-colors"
        >
          <Icon icon={advancedMode ? ChevronDown : ChevronRight} size="xs" />
          Advanced
        </button>
        {advancedMode && (
          <FormField label="JVM arguments">
            <TextInput
              label="JVM arguments"
              value={form.jvmArgs}
              onChange={(e) => setForm((f) => ({ ...f, jvmArgs: e.target.value }))}
              placeholder="-Xms512M -Xmx2G -XX:+UseG1GC"
            />
          </FormField>
        )}
      </div>
    </>
  )

  return (
    <div className="flex flex-col gap-4">
      {children ? (
        // An existing server: what is typed on the left, what the install says
        // on the right. The height holds the left column with Advanced open and
        // the version list open on the right, so neither resizes the dialog.
        <div className="flex h-[500px] gap-6">
          <div className="flex min-w-0 flex-1 flex-col gap-4">{fields}</div>
          <aside className="bg-surface flex w-80 shrink-0 flex-col gap-4 p-4">{children}</aside>
        </div>
      ) : (
        fields
      )}

      {problem && (
        <p role="alert" className="text-danger m-0">
          {problem}
        </p>
      )}

      <DialogActions>
        {onDisconnect && (
          <Button variant="danger-quiet" onClick={onDisconnect} className="mr-auto">
            Disconnect
          </Button>
        )}
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="accent" onClick={submit}>
          {submitLabel}
        </Button>
      </DialogActions>
    </div>
  )
}
