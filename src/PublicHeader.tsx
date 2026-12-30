import { WORKSPACE_ENABLED } from './lib/site'

/** Header for the public pages (verify, privacy, terms). */
export function PublicHeader() {
  return (
    <header className="lp-header">
      <div className="lp-header-inner">
        <a className="lp-brand" href="/" aria-label="PayFlow Private home">
          <span className="lp-brand-mark" aria-hidden="true"><span /></span>
          <span className="lp-brand-name">PayFlow <em>Private</em></span>
        </a>
        <nav className="legal-nav" aria-label="Primary">
          <a href="/docs">Docs</a>
          <a href="/verify">Verify</a>
          {WORKSPACE_ENABLED && <a href="/workspace">Workspace</a>}
          <a className="lp-btn lp-btn-accent lp-btn-small" href="/app">Launch app</a>
        </nav>
      </div>
    </header>
  )
}
