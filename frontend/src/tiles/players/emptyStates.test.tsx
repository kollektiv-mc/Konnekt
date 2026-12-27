import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { PlayerRoster } from './PlayerRoster'

vi.mock('../../../wailsjs/go/main/App')

// The roster used to render an empty list as "No players online" whatever the
// reason, so an unreachable server was indistinguishable from an idle one
// (agent_docs/HEALTH_CHECKLIST.md's ErrorBoundary item; HEALTH_LOG.md 2026-08-20).
// Asserting it here rather than at a desk: a jsdom render is the whole check.
// Vitest runs with `globals: false`, so RTL cannot register its own auto-cleanup
// afterEach and a previous test's DOM would still be mounted.
afterEach(cleanup)

describe('empty-state wording', () => {
  it('says there are no players when the server answered', () => {
    render(<PlayerRoster players={[]} reachable serverId="srv1" onMutated={() => {}} />)
    expect(screen.getByText('No players yet')).toBeTruthy()
  })

  it('says unreachable when the roster fetch failed', () => {
    render(<PlayerRoster players={[]} reachable={false} serverId="srv1" onMutated={() => {}} />)
    expect(screen.getByText('Server unreachable')).toBeTruthy()
  })
})
