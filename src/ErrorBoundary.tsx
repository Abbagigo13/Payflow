import { Component, type ReactNode } from 'react'
import { CircleAlert, RefreshCw } from 'lucide-react'

type Props = { children: ReactNode }
type State = { hasError: boolean; message: string }

class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: unknown): State {
    return { hasError: true, message: error instanceof Error ? error.message : 'Unexpected application error' }
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="error-boundary-page">
        <div className="error-boundary-card">
          <span className="error-boundary-icon"><CircleAlert size={22} /></span>
          <span className="eyebrow"><span className="eyebrow-line" /> PayFlow Private</span>
          <h1>Something went wrong.</h1>
          <p>{this.state.message}</p>
          <button className="button button-primary button-md" onClick={() => window.location.reload()}>
            <RefreshCw size={15} /> Reload the app
          </button>
        </div>
      </div>
    )
  }
}

export default ErrorBoundary
