import { Component, type ErrorInfo, type ReactNode } from 'react'
import { reportClientError } from '../lib/clientErrors'

interface Props {
  children: ReactNode
  /**
   * What to render in place of a subtree that threw. The default fills the
   * viewport, which is right for the app-level boundary in `main.tsx` and
   * absurd anywhere smaller — the Overview panel wraps each summary card in
   * its own boundary so one failing tile summary does not blank the panel,
   * and passes a fallback that fits a card.
   *
   * A function receives the error, for a fallback that wants to show the
   * message or offer a way back: `TileWrapper` wraps every tile's content
   * slot this way, so a tile that throws says so inside its own frame and
   * offers a retry, rather than the whole dashboard becoming "render error".
   * Recovery is the parent's job — remount the boundary with a new `key` and
   * it renders its children again from scratch.
   */
  fallback?: ReactNode | ((error: Error) => ReactNode)
}
interface State {
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  // What the screen shows is decided above; this is what the log gets. React
  // reports a caught error through console.error, which a packaged build
  // discards, so without this a crash the user can see is one they cannot
  // attach to a report (#245). The component stack is the part worth having:
  // it names the tile, where a minified JS stack does not.
  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError('render', error, info.componentStack ?? undefined)
  }

  render() {
    if (this.state.error) {
      const { fallback } = this.props
      if (typeof fallback === 'function') return fallback(this.state.error)
      if (fallback !== undefined) return fallback
      return (
        <div className="bg-canvas flex h-screen items-center justify-center p-4">
          <div className="bg-overlay shadow-overlay flex w-full max-w-md flex-col gap-4 p-6">
            <h1 className="m-0 text-xl font-semibold">Render error</h1>
            <p className="text-text-secondary m-0 break-all">{this.state.error.message}</p>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
