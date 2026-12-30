import { PublicHeader } from './PublicHeader'
import { SiteFooter } from './SiteFooter'

/** Shown at /workspace on deployments that have no backend API configured. */
export default function WorkspaceDisabled() {
  return (
    <div className="lp-page legal-page">
      <PublicHeader />
      <main className="legal-main">
        <article className="legal-article">
          <p className="legal-kicker">Optional module</p>
          <h1>Workspace is not enabled here</h1>
          <p className="legal-intro">The Workspace adds organisations, notifications, reports and treasury approvals on top of the payroll contract. It needs its own backend, which this deployment does not have. Everything else works without it.</p>
          <p><a className="lp-text-link" href="/app">Open the app</a> &middot; <a className="lp-text-link" href="/docs">Read the docs</a></p>
        </article>
      </main>
      <SiteFooter />
    </div>
  )
}
