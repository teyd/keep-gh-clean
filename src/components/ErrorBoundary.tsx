import { Component, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  /** Clears whatever made the render fail, such as cached API data. */
  onReset?: () => void
}
type State = { error: Error | null; key: number }

/**
 * Keeps a render error from blanking the page. Resetting clears the cache through
 * `onReset` and remounts the tree, so a recovery attempt is not just a re-render of
 * the same bad state. The token stays in storage, so no second sign-in is needed.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: 0 }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  reset = () => {
    this.props.onReset?.()
    this.setState((s) => ({ error: null, key: s.key + 1 }))
  }

  render() {
    if (!this.state.error) {
      return (
        <div key={this.state.key} className="contents">
          {this.props.children}
        </div>
      )
    }

    return (
      <div className="mx-auto max-w-xl space-y-3 p-6">
        <h1 className="text-lg font-semibold">Something broke while rendering the page</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Your token is still stored. You can try again, or reload to start over.
        </p>
        <pre className="overflow-auto rounded-md border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-700 dark:bg-zinc-900">
          {this.state.error.message}
        </pre>
        <div className="flex gap-2">
          <button
            onClick={this.reset}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
          >
            Try again
          </button>
          <button
            onClick={() => window.location.reload()}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            Reload
          </button>
        </div>
      </div>
    )
  }
}
