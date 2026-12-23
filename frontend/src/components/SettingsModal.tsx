import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useSettingsStore } from '../stores/useSettingsStore'
import type { AppSettings } from '../types'
import {
  ACCENT_PRESETS,
  SUCCESS_PRESETS,
  WARNING_PRESETS,
  DANGER_PRESETS,
  BUILTIN_SKINS,
  resolveSkin,
} from '../lib/theme'
import type { SkinDefinition } from '../lib/theme'
import { Segmented } from './ui/Segmented'
import { ColorSwatch, SELECTED_RING } from './ui/ColorSwatch'
import { ChevronDown, ChevronRight, Plus } from '../lib/icons'
import { Icon } from './ui/Icon'
import { Tooltip } from './ui/Tooltip'
import { Collapsible } from './ui/Collapsible'
import { Button } from './ui/Button'
import { FadeText } from './ui/FadeText'
import { TextInput } from './ui/TextInput'
import { ListRow, SettingGroup, SettingRow, ToggleRow } from './ui/SettingRow'
import { TOAST_CATEGORIES } from '../lib/toast'
import { DESKTOP_CATEGORIES } from '../lib/notify'
import {
  OpenDataDir,
  GetAppVersion,
  GetDataDir,
  GetLogPath,
  CheckForUpdates,
  DownloadAndInstallUpdate,
} from '../../wailsjs/go/main/App'
import { BrowserOpenURL, EventsOn } from '../../wailsjs/runtime/runtime'
import type { models } from '../../wailsjs/go/models'
import { isRemoteBrowser, readOr } from '../lib/ipc'
import { PlainDataDir, ReloadNote, UpdateFromDesktop } from './settings/RemoteNotes'
import { FontSettings } from './settings/FontSettings'
import { HelpPane } from './settings/HelpPane'
import { WebviewGpuSetting } from './settings/WebviewGpuSetting'
import { ModSourcesPane } from './settings/ModSourcesPane'
import { CHANGELOG_URL, countItems, releaseLabel, splitSections } from '../lib/changelog'
import { useReleaseNotes } from '../hooks/useReleaseNotes'
import { useUiStore } from '../stores/useUiStore'
import { Page, Panel, PanelBar } from './ui/Panel'
import { PageLayer } from './ui/PageLayer'
import { usePageFade } from '../hooks/usePageFade'
import { EVENTS } from '../lib/constants'
import { releaseUrlToOpen } from '../lib/releaseUrl'
import { isDevBuild, isSnapshotVersion } from '../hooks/useUpdateCheck'

// Fetched when the pane is first opened: most sessions never open it, and the
// entry chunk has a budget (`pnpm check-bundle`).
const DestinationsPane = lazy(() =>
  import('./settings/DestinationsPane').then((m) => ({ default: m.DestinationsPane })),
)
const RemoteAccessPane = lazy(() =>
  import('./settings/RemoteAccessPane').then((m) => ({ default: m.RemoteAccessPane })),
)

type UpdateFn = (patch: Partial<AppSettings>) => Promise<void>

export type SettingsSection =
  | 'appearance'
  | 'general'
  | 'console'
  | 'notifications'
  | 'destinations'
  | 'sources'
  | 'remote'
  | 'changelog'
  | 'help'
  | 'about'

const NAV: { id: SettingsSection; label: string }[] = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'general', label: 'General' },
  { id: 'console', label: 'Console' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'destinations', label: 'Destinations' },
  { id: 'sources', label: 'Mod sources' },
  { id: 'remote', label: 'Remote Access' },
  { id: 'changelog', label: "What's New" },
  { id: 'help', label: 'Help' },
  { id: 'about', label: 'About' },
]

// Panes of switches and short fields. Left at the pane's full width, a switch
// sits a thousand pixels from its label; the Remote Access board's left column
// is 552px.
const NARROW_PANES: SettingsSection[] = ['general', 'console', 'notifications']

const THEME_OPTIONS = [
  { value: 'dark' as const, label: 'Dark' },
  { value: 'light' as const, label: 'Light' },
  { value: 'system' as const, label: 'System' },
]

/**
 * The patch a skin card sends: everything the skin decides, in one write.
 *
 * The accent always comes along, because each skin is designed around a hue and
 * keeping the previous one read as a half-applied theme. It is a starting point
 * rather than a lock, since the accent picker below overrides it and that choice
 * then stands until the next skin switch.
 *
 * A dark-only skin picked while the stored theme is `light` also carries
 * `theme: 'dark'`. One patch rather than two writes throughout: the store calls
 * `applySkin` on every update, so a follow-up write would paint a frame of the
 * old accent, or of light-mode-on-a-dark-skin, before correcting itself.
 *
 * `system` is deliberately left alone. It is still a legitimate choice here, and
 * `applySkin` resolves it to dark for as long as a dark-only skin is active
 * without destroying the preference the user set.
 */
function skinPatch(skinId: string, theme: AppSettings['theme']): Partial<AppSettings> {
  const skin = resolveSkin(skinId)
  const patch: Partial<AppSettings> = { skinId, accentColor: skin.accent }
  if (theme === 'light' && !skin.supportsLight) patch.theme = 'dark'
  return patch
}

const UPDATE_CHANNEL_OPTIONS = [
  { value: 'stable' as const, label: 'Stable' },
  { value: 'snapshot' as const, label: 'Snapshot' },
]

const BG_STYLE_OPTIONS = [
  { value: 'solid' as const, label: 'Solid' },
  { value: 'gradient' as const, label: 'Gradient' },
]

/**
 * Settings: a page under the top bar, a nav panel beside the pane it selects
 * (docs/design/app/Settings.dc.html). App-wide, so no server tab is selected
 * while it is open; the top bar's Close Settings ends it.
 */
export function SettingsModal() {
  const open = useUiStore((s) => s.settingsOpen)
  const initialSection = useUiStore((s) => s.settingsSection)
  const onClose = useUiStore((s) => s.closeSettings)
  const { settings, error, update, clearError } = useSettingsStore()
  const [section, setSection] = useState<SettingsSection>(initialSection ?? 'appearance')
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open && initialSection) setSection(initialSection)
  }
  // A browser served by the listener cannot call any Remote Access method,
  // General holds host behaviour that its in-memory settings could not keep, and
  // a bucket's or CurseForge's credential is typed at the desktop, not into a
  // browser.
  const hostOnly = (id: SettingsSection) =>
    id === 'remote' || id === 'general' || id === 'destinations' || id === 'sources'
  const nav = NAV.filter((n) => !hostOnly(n.id) || !isRemoteBrowser())
  const page = usePageFade(open)
  // Fetched once here rather than in each pane: General needs it to say whether
  // this build already follows the snapshot channel, and About both displays it
  // and gates the install button on it. Null outside a Wails context.
  const [version, setVersion] = useState<string | null>(null)

  // Every control in every pane writes through this. The store has already put
  // the control back by the time the rejection lands, so there is nothing local
  // to revert — the swallow here just keeps a fire-and-forget `onChange` from
  // raising an unhandled rejection, and `error` says what happened.
  const save: UpdateFn = useCallback((patch) => update(patch).catch(() => {}), [update])

  // Gated on `open` because this component stays mounted from its first open
  // (it renders null when closed), and an unconditional effect here would make
  // Settings-only lookups while the dialog is shut.
  //
  // Through `readOr` rather than a bare `.catch()`: with no Wails bridge the
  // binding throws synchronously instead of rejecting, and the throw took the
  // whole app down the moment Settings opened in the `frontend-dev` preset.
  useEffect(() => {
    if (!open) return
    readOr(GetAppVersion, null).then(setVersion)
  }, [open])

  // A stale message from a previous visit would read as a failure of whatever
  // the user is about to touch.
  useEffect(() => {
    if (open) clearError()
  }, [open, clearError])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!page.mounted) return null

  return (
    <PageLayer shown={page.shown} layer="z-modal">
      <Page className="phone:flex-col">
        {/* On a phone the nav is a scrolling row above the pane, so the
            pane keeps the full width. */}
        <Panel
          as="nav"
          aria-label="Settings"
          className="phone:w-full phone:flex-row phone:overflow-x-auto phone:py-0 w-60 shrink-0 pb-2"
        >
          <PanelBar title="Settings" className="phone:hidden" />
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              aria-current={section === item.id ? 'true' : undefined}
              className={`phone:shrink-0 phone:whitespace-nowrap cursor-pointer px-3 py-2 text-left text-base ${
                section === item.id
                  ? 'bg-hover text-text-primary'
                  : 'text-text-secondary hover:bg-hover hover:text-text-primary bg-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </Panel>

        <Panel className="phone:p-3 flex-1 gap-6 overflow-y-auto p-6">
          <h2 className="m-0 text-xl font-semibold">{nav.find((n) => n.id === section)?.label}</h2>

          {error && (
            <div role="alert" className="text-danger bg-danger/10 px-3 py-2">
              Couldn&apos;t save that setting: {error}
            </div>
          )}

          {/* Keyed on the section so each switch remounts the pane. */}
          <div
            key={section}
            className={`flex flex-col gap-6 ${NARROW_PANES.includes(section) ? 'max-w-[552px]' : ''}`}
          >
            <ReloadNote section={section} />
            {section === 'appearance' && <AppearancePane settings={settings} update={save} />}
            {section === 'general' && nav.some((n) => n.id === 'general') && (
              <GeneralPane settings={settings} update={save} version={version} />
            )}
            {section === 'console' && <ConsolePane settings={settings} update={save} />}
            {section === 'notifications' && <NotificationsPane settings={settings} update={save} />}
            {section === 'destinations' && nav.some((n) => n.id === 'destinations') && (
              <Suspense fallback={null}>
                <DestinationsPane />
              </Suspense>
            )}
            {section === 'sources' && nav.some((n) => n.id === 'sources') && <ModSourcesPane />}
            {section === 'remote' && nav.some((n) => n.id === 'remote') && (
              <Suspense fallback={null}>
                <RemoteAccessPane />
              </Suspense>
            )}
            {section === 'changelog' && <ChangelogPane />}
            {section === 'help' && <HelpPane version={version} />}
            {section === 'about' && <AboutPane version={version} />}
          </div>
        </Panel>
      </Page>
    </PageLayer>
  )
}

// ─── Shared local components ──────────────────────────────────────────────────

function ColorField({
  value,
  onChange,
  presets,
}: {
  value: string
  onChange: (hex: string) => void
  presets: readonly { label: string; hex: string }[]
}) {
  const isPreset = presets.some((p) => p.hex.toLowerCase() === value.toLowerCase())
  return (
    <div className="flex flex-wrap items-center gap-2">
      {presets.map((preset) => (
        <ColorSwatch
          key={preset.hex}
          hex={preset.hex}
          label={preset.label}
          selected={value.toLowerCase() === preset.hex.toLowerCase()}
          onClick={() => onChange(preset.hex)}
        />
      ))}
      <label
        className={`relative flex size-7 shrink-0 cursor-pointer items-center justify-center ${
          isPreset ? 'bg-hover text-text-muted' : SELECTED_RING
        }`}
        // eslint-disable-next-line no-restricted-syntax -- value is an arbitrary runtime hex color, not a static token
        style={isPreset ? undefined : { background: value }}
      >
        {isPreset && <Icon icon={Plus} size="sm" />}
        <input
          type="color"
          aria-label="Custom color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute h-0 w-0 opacity-0"
        />
      </label>
    </div>
  )
}

function SkinCard({
  skin,
  selected,
  onClick,
}: {
  skin: SkinDefinition
  selected: boolean
  onClick: () => void
}) {
  const [ground, panel] = skin.previewColors
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`bg-canvas text-text-primary phone:w-[calc(50%-4px)] w-[200px] cursor-pointer text-left ${
        selected ? SELECTED_RING : ''
      }`}
    >
      <span
        className="block h-[72px]"
        // eslint-disable-next-line no-restricted-syntax -- the preview is two runtime hexes from skin.previewColors
        style={{ background: `linear-gradient(90deg, ${ground} 0 30%, ${panel} 30% 100%)` }}
      />
      <span className="block px-3 py-2">{skin.name}</span>
    </button>
  )
}

// ─── Appearance ───────────────────────────────────────────────────────────────

const STATUS_COLORS = [
  { label: 'Success', key: 'successColor' as const, presets: SUCCESS_PRESETS },
  { label: 'Warning', key: 'warningColor' as const, presets: WARNING_PRESETS },
  { label: 'Error', key: 'dangerColor' as const, presets: DANGER_PRESETS },
]

function AppearancePane({ settings, update }: { settings: AppSettings; update: UpdateFn }) {
  // Only the Default skin is solved against the light theme; the rest write
  // inline token overrides that outrank it (see SkinDefinition.supportsLight).
  // Offering Light for those would offer a mode the app then refuses to render.
  const activeSkin = resolveSkin(settings.skinId)
  const themeOptions = THEME_OPTIONS.map((opt) =>
    opt.value === 'light' && !activeSkin.supportsLight ? { ...opt, disabled: true } : opt,
  )
  // The stored value, except where applySkin is overriding it. Picking a
  // dark-only skin writes `dark` outright, so this only differs for a settings
  // file that predates the flag or was hand-edited — where showing Light both
  // selected and disabled would describe a mode the app is not in.
  const shownTheme =
    settings.theme === 'light' && !activeSkin.supportsLight ? 'dark' : settings.theme

  const [advancedOpen, setAdvancedOpen] = useState(false)

  return (
    <>
      <SettingRow label="Skin">
        <div
          role="group"
          aria-label="Skin"
          data-testid="skin-gallery"
          className="flex flex-wrap gap-2"
        >
          {BUILTIN_SKINS.map((skin) => (
            <SkinCard
              key={skin.id}
              skin={skin}
              selected={settings.skinId === skin.id}
              onClick={() => update(skinPatch(skin.id, settings.theme))}
            />
          ))}
        </div>
      </SettingRow>

      <SettingRow label="Mode">
        <Segmented
          label="Mode"
          options={themeOptions}
          value={shownTheme}
          onChange={(theme) => update({ theme })}
        />
      </SettingRow>

      <SettingRow label="Accent color">
        <ColorField
          value={settings.accentColor}
          onChange={(accentColor) => update({ accentColor })}
          presets={ACCENT_PRESETS}
        />
      </SettingRow>

      <SettingRow label="Background">
        <Segmented
          label="Background"
          options={BG_STYLE_OPTIONS}
          value={settings.backgroundStyle}
          onChange={(backgroundStyle) => update({ backgroundStyle })}
        />
      </SettingRow>

      <WebviewGpuSetting
        value={settings.webviewGpu}
        onChange={(webviewGpu) => update({ webviewGpu })}
      />

      {/* Advanced. Closed on every open of Settings, so it is plain state rather
          than a persisted setting. Collapsible keeps its children mounted while
          it is shut, so `inert` is what takes them out of the tab order and the
          accessibility tree until the header opens them. */}
      <div>
        <button
          type="button"
          onClick={() => setAdvancedOpen((open) => !open)}
          aria-expanded={advancedOpen}
          className="text-text-secondary hover:text-text-primary flex cursor-pointer items-center gap-1.5 select-none"
        >
          <Icon icon={advancedOpen ? ChevronDown : ChevronRight} size="sm" />
          Advanced
        </button>
        <Collapsible open={advancedOpen}>
          <div inert={!advancedOpen} className="flex flex-col gap-6 pt-6">
            {/* Per-token font choice. Desktop only: the list is this machine's
                fonts, and a browser served by Remote Access can neither see nor
                persist them. */}
            {!isRemoteBrowser() && (
              <FontSettings fonts={settings.fonts} onChange={(fonts) => update({ fonts })} />
            )}

            <SettingRow label="Status colors">
              <div className="flex flex-col gap-2">
                {STATUS_COLORS.map(({ label, key, presets }) => (
                  <div key={key} className="flex items-center gap-3">
                    <span className="text-text-muted w-20 shrink-0">{label}</span>
                    <ColorField
                      value={settings[key]}
                      onChange={(hex) => update({ [key]: hex } as Partial<AppSettings>)}
                      presets={presets}
                    />
                  </div>
                ))}
              </div>
            </SettingRow>

            {/* Wheel physics. Read per notch by lib/springScroll.ts, so it takes
                effect on the next notch with no restart. */}
            <SettingGroup>
              <ToggleRow
                label="Smooth scrolling"
                checked={settings.smoothScrolling}
                onChange={(v) => update({ smoothScrolling: v })}
              />
            </SettingGroup>
          </div>
        </Collapsible>
      </div>
    </>
  )
}

// ─── General ─────────────────────────────────────────────────────────────────

function GeneralPane({
  settings,
  update,
  version,
}: {
  settings: AppSettings
  update: UpdateFn
  version: string | null
}) {
  return (
    <>
      <SettingGroup>
        <ToggleRow
          label="Auto-start active server"
          checked={settings.autoStartActiveServer}
          onChange={(v) => update({ autoStartActiveServer: v })}
        />
        <ToggleRow
          label="Confirm before stopping"
          checked={settings.confirmBeforeStop}
          onChange={(v) => update({ confirmBeforeStop: v })}
        />
        <ToggleRow
          label="Check for updates on startup"
          checked={settings.checkUpdatesOnStartup}
          onChange={(v) => update({ checkUpdatesOnStartup: v })}
        />
      </SettingGroup>
      <SettingRow label="Stop grace period">
        <div className="flex items-center gap-2">
          <TextInput
            label="Stop grace period"
            type="number"
            min={5}
            max={600}
            step={5}
            value={settings.stopGraceSeconds}
            onChange={(e) =>
              update({ stopGraceSeconds: Math.min(600, Math.max(5, Number(e.target.value))) })
            }
            className="w-24"
          />
          <span className="text-text-muted">seconds</span>
        </div>
      </SettingRow>
      <SettingRow
        label="Update channel"
        note={
          isSnapshotVersion(version ?? '')
            ? 'This build is a snapshot, so it follows the snapshot channel until you install a release.'
            : undefined
        }
      >
        {/* Deliberately shows the stored setting even on a snapshot build,
            where the service overrides it. Forcing the displayed value to
            "Snapshot" would misreport what is on disk and what happens once a
            release is installed. The note under the control says so instead. */}
        <Segmented
          label="Update channel"
          options={UPDATE_CHANNEL_OPTIONS}
          value={settings.updateChannel}
          onChange={(v) => update({ updateChannel: v })}
        />
      </SettingRow>
    </>
  )
}

// ─── Console ─────────────────────────────────────────────────────────────────

function ConsolePane({ settings, update }: { settings: AppSettings; update: UpdateFn }) {
  return (
    <>
      <SettingGroup>
        <ToggleRow
          label="Show timestamps"
          checked={settings.consoleTimestamps}
          onChange={(v) => update({ consoleTimestamps: v })}
        />
      </SettingGroup>
      <SettingRow label="Buffer size">
        <TextInput
          label="Buffer size"
          type="number"
          min={100}
          max={10000}
          step={100}
          value={settings.consoleBufferLines}
          onChange={(e) => update({ consoleBufferLines: Math.max(100, Number(e.target.value)) })}
          className="w-24"
        />
      </SettingRow>
    </>
  )
}

// ─── Notifications ────────────────────────────────────────────────────────────

function NotificationsPane({ settings, update }: { settings: AppSettings; update: UpdateFn }) {
  return (
    <>
      {/* The operating system's notification. Stored as the categories turned
          on, so a category added later starts off. */}
      <SettingGroup title="Desktop">
        {DESKTOP_CATEGORIES.map((c) => (
          <ToggleRow
            key={c.id}
            label={c.label}
            ariaLabel={`${c.label} (desktop)`}
            checked={Boolean(settings.desktopOn[c.id])}
            onChange={(v) => update({ desktopOn: { ...settings.desktopOn, [c.id]: v } })}
          />
        ))}
      </SettingGroup>
      {/* Bubbles that hold a message's full text in the corner of the window
          until dismissed (components/Toasts.tsx). Stored as the categories
          turned off, so a category added later starts on. */}
      <SettingGroup title="In-app bubbles">
        {TOAST_CATEGORIES.map((c) => (
          <ToggleRow
            key={c.id}
            label={c.label}
            checked={!settings.toastsOff[c.id]}
            onChange={(v) => update({ toastsOff: { ...settings.toastsOff, [c.id]: !v } })}
          />
        ))}
      </SettingGroup>
    </>
  )
}

// ─── Changelog ────────────────────────────────────────────────────────────────

function ChangeList({ items, muted }: { items: readonly string[]; muted?: boolean }) {
  return (
    <ul
      className={`m-0 flex list-none flex-col gap-1 p-0 ${muted ? 'text-text-muted' : 'text-text-secondary'}`}
    >
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  )
}

// Release links come from the GitHub API, so they pass the same allowlist as
// the updater's before reaching the OS.
function openRelease(raw: string) {
  const target = releaseUrlToOpen(raw)
  if (!target) return
  try {
    BrowserOpenURL(target)
  } catch {
    /* non-Wails context */
  }
}

function ChangelogItem({ note }: { note: models.ReleaseNote }) {
  const [showRest, setShowRest] = useState(false)
  const { lead, rest } = splitSections(note.sections ?? [])
  const restCount = countItems(rest)
  const published = note.publishedAt ? new Date(note.publishedAt) : null
  const formattedDate =
    published && !Number.isNaN(published.getTime())
      ? published.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
      : ''

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <button
          type="button"
          onClick={() => openRelease(note.url)}
          className="text-text-primary hover:text-text-secondary cursor-pointer font-semibold"
        >
          {releaseLabel(note)}
        </button>
        <span className="text-text-muted shrink-0 text-xs">{formattedDate}</span>
      </div>
      {lead ? (
        <ChangeList items={lead.items} />
      ) : (
        <button
          type="button"
          onClick={() => openRelease(note.url)}
          className="text-text-muted hover:text-text-secondary cursor-pointer self-start"
        >
          This release&apos;s notes are on GitHub
        </button>
      )}
      {restCount > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowRest((v) => !v)}
            className="text-text-muted hover:text-text-secondary cursor-pointer self-start"
          >
            {showRest ? 'Hide' : 'Show'} {restCount} more change{restCount === 1 ? '' : 's'}
          </button>
          {showRest &&
            rest.map((section, i) => (
              <div key={i} className="flex flex-col gap-1">
                {section.title && <span className="text-text-muted">{section.title}</span>}
                <ChangeList items={section.items} muted />
              </div>
            ))}
        </>
      )}
    </div>
  )
}

function ChangelogPane() {
  const [showEarlier, setShowEarlier] = useState(false)
  const state = useReleaseNotes()
  const releases = state.status === 'ready' ? state.notes.releases : []
  const recent = releases.slice(0, 3)
  const earlier = releases.slice(3)

  const openChangelog = () => {
    try {
      BrowserOpenURL(CHANGELOG_URL)
    } catch {
      /* non-Wails context */
    }
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      {state.status === 'loading' && (
        <span className="text-text-muted">Loading release notes…</span>
      )}
      {state.status === 'unavailable' && (
        <span className="text-text-muted">
          Couldn&apos;t reach GitHub for the release notes. They appear here once Konnekt has
          fetched them.
        </span>
      )}
      {state.status === 'ready' && state.notes.stale && (
        <span className="text-text-muted text-xs">
          Couldn&apos;t reach GitHub. Showing the notes saved{' '}
          {new Date(state.notes.fetchedAt).toLocaleDateString()}.
        </span>
      )}
      {state.status === 'ready' && releases.length === 0 && (
        <span className="text-text-muted">No releases up to this build yet.</span>
      )}

      {recent.map((note) => (
        <ChangelogItem key={note.version} note={note} />
      ))}

      {earlier.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowEarlier((v) => !v)}
            aria-expanded={showEarlier}
            className="text-text-secondary hover:text-text-primary flex cursor-pointer items-center gap-1.5 self-start"
          >
            <Icon icon={showEarlier ? ChevronDown : ChevronRight} size="sm" />
            Earlier updates
          </button>
          {showEarlier && earlier.map((note) => <ChangelogItem key={note.version} note={note} />)}
        </>
      )}

      <Button onClick={openChangelog} className="self-start">
        View full changelog on GitHub
      </Button>
    </div>
  )
}

// ─── About ────────────────────────────────────────────────────────────────────

type UpdateCheckState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'upToDate' }
  | { status: 'available'; info: models.UpdateInfo }
  | { status: 'downloading'; info: models.UpdateInfo; percent: number }
  | { status: 'installFailed'; info: models.UpdateInfo; message: string }
  | { status: 'error' }

function AboutPane({ version }: { version: string | null }) {
  const [dataDir, setDataDir] = useState<string | null>(null)
  const [logPath, setLogPath] = useState<string | null>(null)
  const [checkState, setCheckState] = useState<UpdateCheckState>({ status: 'idle' })
  // Second click of the snapshot install confirm. Not folded into
  // UpdateCheckState: it is a property of the button, not of the check, and a
  // seventh variant would have to be threaded through every other branch.
  const [confirmSnapshot, setConfirmSnapshot] = useState(false)

  // Both paths come from the backend rather than being written out here: the
  // data-directory row used to hard-code "~/.config/konnekt", and the log is the
  // one thing worth attaching to a bug report, so show where it is rather than
  // making the user guess. Null outside a Wails context.
  useEffect(() => {
    readOr(GetDataDir, null).then(setDataDir)
    readOr(GetLogPath, null).then(setLogPath)
  }, [])

  // Streaming download progress, per CLAUDE.md's "no useEffect polling — use
  // a Wails event listener" rule. Only applied while actively downloading;
  // cleaned up on unmount so a closed Settings modal doesn't leak a listener.
  //
  // Guarded the way every other subscription in the app is: the runtime
  // helpers dereference `window.runtime` synchronously, so with no bridge
  // subscribing throws and would take this pane down with it.
  useEffect(() => {
    let off: (() => void) | undefined
    try {
      off = EventsOn(EVENTS.UPDATE_PROGRESS, (d?: { percent?: number }) => {
        setCheckState((prev) =>
          prev.status === 'downloading' ? { ...prev, percent: d?.percent ?? prev.percent } : prev,
        )
      })
    } catch {
      /* non-Wails context */
    }
    return () => {
      try {
        off?.()
      } catch {
        /* teardown no-op */
      }
    }
  }, [])

  const openFolder = () => {
    try {
      OpenDataDir().catch(() => {})
    } catch {
      /* non-Wails context */
    }
  }

  // Both the release page and the .rpm link come from the GitHub API, so only
  // this repository's own https pages reach the OS URL handler (#437).
  const openRelease = (url: string) => {
    const target = releaseUrlToOpen(url)
    if (!target) return
    try {
      BrowserOpenURL(target)
    } catch {
      /* non-Wails context */
    }
  }

  const runCheck = async () => {
    // A fresh check must not inherit a confirmation the user gave for a release
    // they are no longer being offered.
    setConfirmSnapshot(false)
    setCheckState({ status: 'checking' })
    try {
      const info = await CheckForUpdates()
      setCheckState(info.updateAvailable ? { status: 'available', info } : { status: 'upToDate' })
    } catch {
      setCheckState({ status: 'error' })
    }
  }

  const runInstall = async (info: models.UpdateInfo) => {
    setCheckState({ status: 'downloading', info, percent: 0 })
    try {
      // On success the app relaunches on the new version — this promise may
      // never resolve in this process. On failure (offline mid-download, a
      // permission-denied swap, a bad checksum) it rejects and we fall back
      // to the manual "open release page" path below.
      await DownloadAndInstallUpdate()
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setCheckState({ status: 'installFailed', info, message })
    }
  }

  return (
    <div className="flex max-w-md flex-col gap-6">
      <SettingGroup>
        <ListRow label="Version">
          <span className="text-text-primary">{version ?? '—'}</span>
        </ListRow>
        <ListRow label="License">
          <span className="text-text-primary">MIT</span>
        </ListRow>
        <ListRow label="Data directory">
          {isRemoteBrowser() ? (
            // OpenDataDir opens a folder on the desktop: not callable from a remote browser.
            <PlainDataDir path={dataDir} />
          ) : (
            <Tooltip text={dataDir ? `Open ${dataDir}` : 'Open config folder'}>
              <button
                type="button"
                onClick={openFolder}
                className="text-text-primary hover:text-text-secondary max-w-60 min-w-0 cursor-pointer"
              >
                <FadeText>{dataDir ?? 'Open folder'}</FadeText>
              </button>
            </Tooltip>
          )}
        </ListRow>
        {logPath && (
          <ListRow label="Log file">
            <Tooltip text={`${logPath}. Attach this to a bug report.`}>
              {isRemoteBrowser() ? (
                <span className="text-text-primary max-w-60 min-w-0">
                  <FadeText>{logPath}</FadeText>
                </span>
              ) : (
                // The log sits directly in the data directory, so its folder is that one.
                <button
                  type="button"
                  onClick={openFolder}
                  className="text-text-primary hover:text-text-secondary max-w-60 min-w-0 cursor-pointer"
                >
                  <FadeText>{logPath}</FadeText>
                </button>
              )}
            </Tooltip>
          </ListRow>
        )}
      </SettingGroup>

      <div className="flex flex-col items-start gap-3">
        <Button
          onClick={runCheck}
          disabled={checkState.status === 'checking' || checkState.status === 'downloading'}
        >
          {checkState.status === 'checking' ? 'Checking…' : 'Check for updates'}
        </Button>

        {checkState.status === 'upToDate' && (
          <span className="text-text-muted">You&apos;re up to date.</span>
        )}
        {checkState.status === 'error' && (
          <span className="text-danger">Couldn&apos;t check for updates. Try again later.</span>
        )}
        {checkState.status === 'available' && (
          <div className="flex flex-col items-start gap-3">
            <span className="text-text-primary">
              {checkState.info.channel === 'snapshot' ? 'Snapshot available' : 'Update available'}:{' '}
              {checkState.info.latestVersion}
            </span>
            {checkState.info.channel === 'snapshot' && (
              <span className="text-warning">
                Rebuilt from the newest code and untested. It can be broken. Back up your server
                directory first.
              </span>
            )}
            {isRemoteBrowser() ? (
              // DownloadAndInstallUpdate replaces the host's executable: not callable from a remote browser.
              <UpdateFromDesktop />
            ) : isDevBuild(version ?? '') ? (
              <span className="text-text-muted">
                Not available in dev builds — restart via a packaged build to install updates.
              </span>
            ) : checkState.info.packageManaged ? (
              <PackageUpdateSteps info={checkState.info} onOpen={openRelease} />
            ) : checkState.info.channel === 'snapshot' ? (
              // Two steps on purpose. A misclick here swaps a working install
              // for untested nightly code, and the warning above is only worth
              // anything if something stops the click that follows it.
              !confirmSnapshot ? (
                <Button onClick={() => setConfirmSnapshot(true)}>Install snapshot…</Button>
              ) : (
                <div className="flex gap-1.5">
                  <Button variant="danger" onClick={() => runInstall(checkState.info)}>
                    Install it anyway
                  </Button>
                  <Button variant="quiet" onClick={() => setConfirmSnapshot(false)}>
                    Cancel
                  </Button>
                </div>
              )
            ) : (
              <Button onClick={() => runInstall(checkState.info)}>Download &amp; Install</Button>
            )}
            <Button variant="quiet" onClick={() => openRelease(checkState.info.releaseUrl)}>
              Open the release page
            </Button>
          </div>
        )}
        {checkState.status === 'downloading' && (
          <div className="flex w-full flex-col gap-2">
            <span className="text-text-primary">
              Downloading {checkState.info.latestVersion}… {checkState.percent}%
            </span>
            <div className="bg-active-surface h-1.5 overflow-hidden">
              <div
                className="bg-text-primary h-full transition-all duration-300"
                // eslint-disable-next-line no-restricted-syntax -- width is a live download-progress percent
                style={{ width: `${checkState.percent}%` }}
              />
            </div>
            <span className="text-text-muted">
              Konnekt will restart automatically once the download finishes.
            </span>
          </div>
        )}
        {checkState.status === 'installFailed' && (
          <div className="flex flex-col items-start gap-2">
            <span className="text-danger">Couldn&apos;t install automatically.</span>
            <span className="text-text-muted break-words">{checkState.message}</span>
            <Button onClick={() => openRelease(checkState.info.releaseUrl)}>
              Open release page
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

// An install from the .rpm cannot replace itself: the binary sits in /usr/bin,
// owned by root and by the package, so the backend reports it as package-managed
// and this takes the place of the install button. The asset's own name goes in
// the command when the release carries one, so it can be pasted as it stands.
function PackageUpdateSteps({
  info,
  onOpen,
}: {
  info: models.UpdateInfo
  onOpen: (url: string) => void
}) {
  const rpm = info.assets.find((a) => a.name.endsWith('.rpm'))
  return (
    <div className="flex flex-col items-start gap-2">
      <span className="text-text-muted">
        Installed from the .rpm package, so it updates through it. Download the new package, then
        run this from the folder it saved to:
      </span>
      <code className="bg-canvas text-text-primary px-3 py-2 font-mono text-xs break-all select-all">
        sudo dnf install ./{rpm?.name ?? 'konnekt-*.x86_64.rpm'}
      </code>
      {rpm && <Button onClick={() => onOpen(rpm.downloadUrl)}>Download the .rpm</Button>}
    </div>
  )
}
