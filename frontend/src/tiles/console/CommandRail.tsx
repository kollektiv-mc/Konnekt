import { FadeText } from '../../components/ui/FadeText'
import { Panel } from '../../components/ui/Panel'
import { RunnerDialogs, RunnerStatus } from '../../components/commands/CommandDialogs'
import { useCommandRunner } from '../../components/commands/useCommandRunner'

/**
 * The console page's commands panel: every command button, name over command,
 * one click to run. Managing them is the Commands tile's job.
 *
 * Hidden at a phone's width: it would take more than half of the log's width,
 * and Commands is its own tile on the home screen there.
 */
export function CommandRail({ serverId }: { serverId: string }) {
  const runner = useCommandRunner(serverId)
  const { items, run, locked } = runner
  return (
    <Panel as="aside" className="phone:hidden w-80 shrink-0 gap-1 overflow-y-auto p-4 max-md:w-64">
      <h2 className="m-0 flex justify-between text-sm font-semibold">
        Commands
        <span className="text-text-muted font-normal">{items.length}</span>
      </h2>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => run(item)}
          disabled={locked(item)}
          className="duration-fast enabled:hover:bg-hover -mx-2 flex min-w-0 cursor-pointer flex-col gap-1 px-2 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="max-w-full min-w-0">
            <FadeText>{item.label}</FadeText>
          </span>
          {item.kind === 'cmd' && (
            <FadeText className="text-text-muted text-1xs font-mono">{item.value}</FadeText>
          )}
        </button>
      ))}
      <div className="mt-auto flex flex-col gap-2 pt-2">
        <RunnerStatus runner={runner} />
      </div>
      <RunnerDialogs runner={runner} />
    </Panel>
  )
}

/**
 * The same commands on a phone, where the rail is hidden: one row of chips
 * over the command input, scrolled sideways.
 */
export function CommandChips({ serverId }: { serverId: string }) {
  const runner = useCommandRunner(serverId)
  const { items, run, locked } = runner
  if (items.length === 0) return null
  return (
    <div className="desk:hidden -mx-3 mt-3 flex shrink-0 [scrollbar-width:none] gap-1.5 overflow-x-auto px-3">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => run(item)}
          disabled={locked(item)}
          className="bg-hover active:bg-active-surface shrink-0 cursor-pointer px-3 py-2 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40"
        >
          {item.label}
        </button>
      ))}
      <RunnerDialogs runner={runner} />
    </div>
  )
}
