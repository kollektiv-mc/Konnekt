import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import { models } from '../../../../wailsjs/go/models'
import { NodePanel, type PanelTab } from './NodePanel'
import type { BlockFlowNode } from './graphMapping'

// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup.
afterEach(cleanup)

const def = (label: string) =>
  models.BlockDef.createFrom({
    id: `action.${label}`,
    category: 'action',
    label,
    description: `${label} description`,
    controlInputs: ['trigger'],
    controlOutputs: [],
    configSchema: [],
  })

const node = (id: string, blockType: string): BlockFlowNode =>
  ({
    id,
    type: 'block',
    position: { x: 0, y: 0 },
    data: { blockType, config: {} },
  }) as unknown as BlockFlowNode

const emptyGraph = () => models.Graph.createFrom({ id: 'g', name: 'g', nodes: [], edges: [] })

function setup(over: Partial<Parameters<typeof NodePanel>[0]> = {}) {
  const props = {
    node: node('n1', 'action.alpha') as BlockFlowNode | undefined,
    def: def('alpha') as models.BlockDef | undefined,
    edges: [],
    tab: 'config' as PanelTab,
    onTab: vi.fn(),
    onChange: vi.fn(),
    getGraph: emptyGraph,
    onOpenDocs: vi.fn(),
    onPreview: vi.fn().mockResolvedValue(models.NodePreview.createFrom({ attributes: [] })),
    ...over,
  }
  const view = render(<NodePanel {...props} />)
  const again = (next: Partial<typeof props>) => view.rerender(<NodePanel {...props} {...next} />)
  return { props, again, ...view }
}

const panel = () => document.querySelector('.nokey') as HTMLElement

describe('NodePanel', () => {
  it('is not drawn without a selected node', () => {
    const { container } = setup({ node: undefined, def: undefined })
    expect(container.firstChild).toBeNull()
  })

  it('titles itself with the block label', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'alpha' })).toBeTruthy()
  })

  it('is 320px wide with 16px of padding, on the right of the page', () => {
    setup()
    expect(panel().className).toContain('w-80')
    expect(panel().className).toContain('p-4')
  })

  it('opts out of the graph key handler', () => {
    setup()
    expect(panel()).toBeTruthy()
  })

  it('shows the config tab by default', () => {
    setup()
    expect(screen.getByText('No settings')).toBeTruthy()
    expect(screen.queryByText('Attributes')).toBeNull()
    expect(screen.getByRole('tab', { name: 'Config' }).getAttribute('aria-selected')).toBe('true')
  })

  it('shows the data tab when it is the chosen one', async () => {
    setup({ tab: 'data' })
    await act(async () => {})
    expect(screen.getByText('Attributes')).toBeTruthy()
    expect(screen.getByText('Console')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Data' }).getAttribute('aria-selected')).toBe('true')
  })

  it('reports a tab click through onTab', () => {
    const { props } = setup()
    fireEvent.click(screen.getByRole('tab', { name: 'Data' }))
    expect(props.onTab).toHaveBeenCalledWith('data')
  })

  it('opens the block docs from the button at the bottom', () => {
    const { props } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Open docs' }))
    expect(props.onOpenDocs).toHaveBeenCalledOnce()
  })

  describe('the data tab', () => {
    it('lists the warnings of the node', async () => {
      setup({ tab: 'data', warnings: ['Stops the server with no warning.'] })
      await act(async () => {})
      expect(screen.getByTestId('node-warnings').textContent).toContain(
        'Stops the server with no warning.',
      )
    })

    it('has no warnings section for a node with nothing to report', async () => {
      setup({ tab: 'data' })
      await act(async () => {})
      expect(screen.queryByTestId('node-warnings')).toBeNull()
    })
  })

  describe('the last run, on the config tab', () => {
    it('shows result, duration and downtime', () => {
      setup({ lastRun: { result: 'Done', failed: false, duration: '4s', downtime: '2m 10s' } })
      const run = screen.getByTestId('node-last-run')
      expect(run.textContent).toContain('Done')
      expect(run.textContent).toContain('4s')
      expect(run.textContent).toContain('2m 10s')
    })

    it('shows a failure in the danger colour, with its reason', () => {
      setup({ lastRun: { result: 'Failed', failed: true, message: 'boom' } })
      expect(screen.getByText('Failed').className).toContain('text-danger')
      expect(screen.getByText('boom').className).toContain('text-danger')
    })

    it('is absent for a block that has not run', () => {
      setup({ lastRun: null })
      expect(screen.queryByTestId('node-last-run')).toBeNull()
    })

    it('is not on the data tab', async () => {
      setup({ tab: 'data', lastRun: { result: 'Done', failed: false } })
      await act(async () => {})
      expect(screen.queryByTestId('node-last-run')).toBeNull()
    })
  })
})
