import { describe, it, expect, beforeEach, vi } from 'vitest'
import * as App from '../../wailsjs/go/main/App'
import { isBuiltInLayout, useLayoutStore } from './useLayoutStore'
import { DEFAULT_LAYOUT_PRESETS } from '../lib/constants'
import { parseLayout, serializeLayout, type GridItem } from '../lib/grid'

vi.mock('../../wailsjs/go/main/App')

const item = (i: string, x = 0, y = 0, w = 4, h = 4): GridItem => ({ i, x, y, w, h })
const stored = (...items: GridItem[]) => serializeLayout(items)
const state = () => useLayoutStore.getState()

// jsdom has no window.go, so `hasWailsBridge()` is false by default. Attach a
// stub for the real-rejection path.
const attachBridge = () => Object.assign(window, { go: {} })

describe('useLayoutStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Reflect.deleteProperty(window, 'go')
    vi.mocked(App.GetActiveLayout).mockResolvedValue('')
    vi.mocked(App.GetLayoutPresets).mockResolvedValue([])
    vi.mocked(App.SaveActiveLayout).mockResolvedValue(undefined)
    vi.mocked(App.SaveActiveTiles).mockResolvedValue(undefined)
    vi.mocked(App.SaveLayoutPreset).mockResolvedValue(undefined)
    vi.mocked(App.DeleteLayoutPreset).mockResolvedValue(undefined)
    useLayoutStore.setState({
      presets: [],
      activePresetName: 'Default',
      currentLayout: [],
      error: null,
    })
  })

  describe('loadPresets', () => {
    it('seeds the built-in layouts when none are stored', async () => {
      await state().loadPresets()
      expect(state().presets).toEqual(DEFAULT_LAYOUT_PRESETS)
      expect(App.SaveLayoutPreset).toHaveBeenCalledTimes(DEFAULT_LAYOUT_PRESETS.length)
      expect(state().activePresetName).toBe('Default')
      expect(state().currentLayout.length).toBeGreaterThan(0)
    })

    it('keeps stored layouts and leaves them unwritten', async () => {
      const mine = { name: 'Mine', layout: stored(item('console')) }
      vi.mocked(App.GetLayoutPresets).mockResolvedValue([mine])
      await state().loadPresets()
      expect(state().presets).toEqual([mine])
      expect(state().activePresetName).toBe('Mine')
      expect(App.SaveLayoutPreset).not.toHaveBeenCalled()
    })

    it('opens on the saved live layout and names its preset', async () => {
      const a = { name: 'A', layout: stored(item('console')) }
      const b = { name: 'B', layout: stored(item('worlds')) }
      vi.mocked(App.GetLayoutPresets).mockResolvedValue([a, b])
      vi.mocked(App.GetActiveLayout).mockResolvedValue(b.layout)
      await state().loadPresets()
      expect(state().currentLayout).toEqual([item('worlds')])
      expect(state().activePresetName).toBe('B')
    })

    it('drops tiles the app no longer registers', async () => {
      const live = stored(item('console'), item('gone', 4, 0))
      vi.mocked(App.GetLayoutPresets).mockResolvedValue([{ name: 'A', layout: live }])
      vi.mocked(App.GetActiveLayout).mockResolvedValue(live)
      await state().loadPresets()
      expect(state().currentLayout.map((l) => l.i)).toEqual(['console'])
    })

    describe('a legacy layout under a built-in name', () => {
      // Essentials as v0.2.0-alpha.3 shipped it, and the same with one tile moved.
      const shipped = [
        { i: 'stats', x: 0, y: 0, w: 2, h: 6 },
        { i: 'performance', x: 2, y: 0, w: 2, h: 6 },
        { i: 'players', x: 4, y: 0, w: 2, h: 6 },
        { i: 'console', x: 0, y: 6, w: 4, h: 12 },
        { i: 'quick-commands', x: 4, y: 6, w: 2, h: 6 },
        { i: 'notifications', x: 4, y: 12, w: 2, h: 6 },
      ]
      const own = JSON.stringify([
        { ...shipped[0], x: 2 },
        { ...shipped[1], x: 0 },
        ...shipped.slice(2),
      ])
      const builtIn = DEFAULT_LAYOUT_PRESETS.find((p) => p.name === 'Essentials')!.layout

      it('is replaced by the new built-in when it is the shipped one', async () => {
        vi.mocked(App.GetLayoutPresets).mockResolvedValue([
          { name: 'Essentials', layout: JSON.stringify(shipped) },
        ])
        await state().loadPresets()
        expect(state().presets).toEqual([{ name: 'Essentials', layout: builtIn }])
        expect(vi.mocked(App.SaveLayoutPreset).mock.calls).toEqual([['Essentials', builtIn]])
      })

      it('is copied before it is replaced when the user had changed it', async () => {
        const taken = { name: 'Essentials (old)', layout: stored(item('console')) }
        vi.mocked(App.GetLayoutPresets).mockResolvedValue([
          { name: 'Essentials', layout: own },
          taken,
        ])
        await state().loadPresets()
        expect(state().presets.map((p) => p.name)).toEqual([
          'Essentials',
          'Essentials (old)',
          'Essentials (old 2)',
        ])
        expect(state().presets[0].layout).toBe(builtIn)
        expect(state().presets[1]).toEqual(taken)
        expect(parseLayout(state().presets[2].layout)).toEqual(parseLayout(own))
        expect(vi.mocked(App.SaveLayoutPreset).mock.calls).toEqual([
          ['Essentials (old 2)', own],
          ['Essentials', builtIn],
          ['Essentials (old 2)', state().presets[2].layout],
        ])
      })

      it('stays in the file when the copy cannot be written', async () => {
        vi.mocked(App.GetLayoutPresets).mockResolvedValue([{ name: 'Essentials', layout: own }])
        vi.mocked(App.SaveLayoutPreset).mockRejectedValueOnce(new Error('disk full'))
        await state().loadPresets()
        expect(state().presets).toEqual([{ name: 'Essentials', layout: builtIn }])
        expect(App.SaveLayoutPreset).toHaveBeenCalledTimes(1)
      })
    })

    it('converts a legacy layout of the user to the twelve column form', async () => {
      const legacy = JSON.stringify([
        { i: 'console', x: 0, y: 0, w: 3, h: 4 },
        { i: 'worlds', x: 3, y: 0, w: 3, h: 4 },
      ])
      vi.mocked(App.GetLayoutPresets).mockResolvedValue([{ name: 'Mine', layout: legacy }])
      await state().loadPresets()
      const converted = state().presets[0].layout
      expect(parseLayout(converted)).toEqual([
        { i: 'console', x: 0, y: 0, w: 6, h: 12 },
        { i: 'worlds', x: 6, y: 0, w: 6, h: 12 },
      ])
      expect(App.SaveLayoutPreset).toHaveBeenCalledWith('Mine', converted)
    })

    // Seven tiles above one another do not fit twelve rows; `not json` never reads.
    it.each([
      [
        'a legacy layout too tall to convert',
        JSON.stringify(
          Array.from({ length: 7 }, (_, n) => ({ i: `t${n}`, x: 0, y: n * 4, w: 3, h: 4 })),
        ),
      ],
      ['a corrupt layout', 'not json'],
    ])('shows Default for %s and leaves the file alone', async (_, layout) => {
      vi.mocked(App.GetLayoutPresets).mockResolvedValue([{ name: 'Mine', layout }])
      await state().loadPresets()
      expect(parseLayout(state().presets[0].layout)).toEqual(
        parseLayout(DEFAULT_LAYOUT_PRESETS[0].layout),
      )
      expect(App.SaveLayoutPreset).not.toHaveBeenCalled()
    })

    it('degrades to the built-ins when every binding rejects', async () => {
      vi.mocked(App.GetLayoutPresets).mockRejectedValue(new Error('no bridge'))
      vi.mocked(App.GetActiveLayout).mockRejectedValue(new Error('no bridge'))
      vi.mocked(App.SaveLayoutPreset).mockRejectedValue(new Error('no bridge'))
      await state().loadPresets()
      expect(state().presets).toEqual(DEFAULT_LAYOUT_PRESETS)
      expect(state().activePresetName).toBe('Default')
    })
  })

  describe('loadPreset', () => {
    it('shows the preset and persists both the layout and the tile ids', () => {
      useLayoutStore.setState({
        presets: [{ name: 'A', layout: stored(item('console'), item('stats', 4, 0)) }],
      })
      state().loadPreset('A')
      expect(state().activePresetName).toBe('A')
      expect(state().currentLayout.map((l) => l.i)).toEqual(['console', 'stats'])
      expect(App.SaveActiveLayout).toHaveBeenCalledWith(
        stored(item('console'), item('stats', 4, 0)),
      )
      expect(App.SaveActiveTiles).toHaveBeenCalledWith(['console', 'stats'])
    })

    it('does nothing for an unknown name', () => {
      useLayoutStore.setState({ activePresetName: 'A' })
      state().loadPreset('Missing')
      expect(state().activePresetName).toBe('A')
      expect(App.SaveActiveLayout).not.toHaveBeenCalled()
    })
  })

  describe('savePreset', () => {
    it('stores the dashboard as it stands under a new name', async () => {
      useLayoutStore.setState({
        presets: [{ name: 'A', layout: stored(item('a')) }],
        currentLayout: [item('console')],
      })
      await state().savePreset('B')
      expect(state().presets.map((p) => p.name)).toEqual(['A', 'B'])
      expect(state().activePresetName).toBe('B')
      expect(App.SaveLayoutPreset).toHaveBeenCalledWith('B', stored(item('console')))
    })

    it('updates a preset of the same name in place', async () => {
      useLayoutStore.setState({
        presets: [
          { name: 'A', layout: stored(item('a')) },
          { name: 'B', layout: stored(item('b')) },
        ],
        currentLayout: [item('console')],
      })
      await state().savePreset('A')
      expect(state().presets).toEqual([
        { name: 'A', layout: stored(item('console')) },
        { name: 'B', layout: stored(item('b')) },
      ])
    })

    it('lists nothing and records the error when the backend rejects', async () => {
      attachBridge()
      useLayoutStore.setState({ presets: [], currentLayout: [item('console')] })
      vi.mocked(App.SaveLayoutPreset).mockRejectedValue(new Error('disk full'))
      await expect(state().savePreset('B')).rejects.toThrow('disk full')
      expect(state().presets).toEqual([])
      expect(state().error).toBe('disk full')
    })

    it('still lists the preset when there is no bridge to save to', async () => {
      vi.mocked(App.SaveLayoutPreset).mockRejectedValue(new Error('no bridge'))
      await state().savePreset('B')
      expect(state().presets.map((p) => p.name)).toEqual(['B'])
      expect(state().error).toBeNull()
    })
  })

  describe('resetPreset', () => {
    it('puts a built-in back to how it shipped, and saves it', async () => {
      useLayoutStore.setState({
        presets: [{ name: 'Default', layout: stored(item('console')) }],
        currentLayout: [item('console')],
      })
      state().resetPreset('Default')
      await vi.waitFor(() =>
        expect(state().presets[0].layout).toBe(DEFAULT_LAYOUT_PRESETS[0].layout),
      )
      expect(state().currentLayout).toEqual(parseLayout(DEFAULT_LAYOUT_PRESETS[0].layout))
      expect(App.SaveLayoutPreset).toHaveBeenCalledWith('Default', DEFAULT_LAYOUT_PRESETS[0].layout)
    })

    it('puts a custom layout back to how it was saved', () => {
      useLayoutStore.setState({
        presets: [{ name: 'Mine', layout: stored(item('console')) }],
        currentLayout: [item('console'), item('stats', 4, 0)],
      })
      state().resetPreset('Mine')
      expect(state().currentLayout).toEqual([item('console')])
      expect(App.SaveLayoutPreset).not.toHaveBeenCalled()
    })
  })

  describe('deletePreset', () => {
    const two = [
      { name: 'A', layout: stored(item('console')) },
      { name: 'B', layout: stored(item('stats')) },
    ]

    it('removes the preset and leaves another active one alone', async () => {
      useLayoutStore.setState({ presets: two, activePresetName: 'B' })
      await state().deletePreset('A')
      expect(state().presets.map((p) => p.name)).toEqual(['B'])
      expect(App.DeleteLayoutPreset).toHaveBeenCalledWith('A')
      expect(state().activePresetName).toBe('B')
    })

    it('shows the first remaining preset when the active one goes', async () => {
      useLayoutStore.setState({ presets: two, activePresetName: 'A' })
      await state().deletePreset('A')
      expect(state().activePresetName).toBe('B')
      expect(state().currentLayout).toEqual([item('stats')])
    })

    it('keeps the preset and records the error when the backend rejects', async () => {
      attachBridge()
      useLayoutStore.setState({ presets: two, activePresetName: 'A' })
      vi.mocked(App.DeleteLayoutPreset).mockRejectedValue(new Error('file in use'))
      await expect(state().deletePreset('A')).rejects.toThrow('file in use')
      expect(state().presets).toHaveLength(2)
      expect(state().error).toBe('file in use')
    })
  })

  describe('updateLayout', () => {
    it('sets the layout and persists it with the tile ids', () => {
      const layout = [item('console'), item('stats', 4, 0)]
      state().updateLayout(layout)
      expect(state().currentLayout).toEqual(layout)
      expect(App.SaveActiveLayout).toHaveBeenCalledWith(serializeLayout(layout))
      expect(App.SaveActiveTiles).toHaveBeenCalledWith(['console', 'stats'])
    })

    it('stores only the five grid fields of an item', () => {
      state().updateLayout([{ ...item('console'), moved: true } as GridItem])
      expect(state().currentLayout).toEqual([item('console')])
    })

    it('keeps the arranged layout and records the error on a rejection', async () => {
      attachBridge()
      vi.mocked(App.SaveActiveLayout).mockRejectedValue(new Error('disk full'))
      state().updateLayout([item('console')])
      expect(state().currentLayout).toEqual([item('console')])
      await vi.waitFor(() => expect(state().error).toBe('disk full'))
    })
  })

  it('knows which layouts are built in', () => {
    expect(isBuiltInLayout('Default')).toBe(true)
    expect(isBuiltInLayout('Mine')).toBe(false)
  })
})
