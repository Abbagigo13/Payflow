import { GITHUB_URL, WORKSPACE_ENABLED } from './lib/site'

function FooterBrand() {
  return (
    <a className="lp-brand" href="/" aria-label="PayFlow Private home">
      <span className="lp-brand-mark" aria-hidden="true"><span /></span>
      <span className="lp-brand-name">PayFlow <em>Private</em></span>
    </a>
  )
}

/** The one footer used by the landing page, docs, workspace, verify and legal pages. */
export function SiteFooter() {
  const year = new Date().getFullYear()
  return (
    <footer className="lp-footer site-footer">
      <div className="lp-footer-inner">
        <div className="lp-footer-brand"><FooterBrand /><p>Private payroll for onchain teams. Testnet prototype.</p></div>
        <nav className="lp-footer-links" aria-label="Footer">
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/docs">Documentation</a>
          <a href="/verify">Verify</a>
          {WORKSPACE_ENABLED && <a href="/workspace">Workspace</a>}
          <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub</a>
        </nav>
        <div className="lp-footer-meta"><span><span className="lp-live-dot" /> BNB testnet</span></div>
      </div>
      <div className="lp-footer-inner site-footer-legal">
        <p>&copy; {year} PayFlow Private. Released under the MIT License.</p>
        <p>Built with Zama FHEVM on BNB Smart Chain testnet. Not affiliated with or endorsed by Zama or BNB Chain.</p>
      </div>
    </footer>
  )
}

/** A slim version for the bottom of the dashboard content area. */
export function SlimFooter() {
  const year = new Date().getFullYear()
  return (
    <footer className="slim-footer">
      <span>&copy; {year} PayFlow Private. Released under the MIT License.</span>
      <span className="slim-footer-links">
        <a href="/privacy">Privacy Policy</a>
        <a href="/terms">Terms of Service</a>
        <a href="/docs">Documentation</a>
        <a href="/verify">Verify</a>
        <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub</a>
      </span>
      <span>Built with Zama FHEVM on BNB Smart Chain testnet. Not affiliated with or endorsed by Zama or BNB Chain.</span>
    </footer>
  )
}
