import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { WORKSPACE_ENABLED } from './lib/site'

/** Header for the public pages (verify, privacy, terms). Collapses into a drawer on tablets and phones. */
export function PublicHeader() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <header className="lp-header">
      <div className="lp-header-inner">
        <a className="lp-brand" href="/" aria-label="PayFlow Private home">
          <span className="lp-brand-mark" aria-hidden="true"><span /></span>
          <span className="lp-brand-name">PayFlow <em>Private</em></span>
        </a>
        <nav className={`lp-nav ${open ? 'lp-nav-open' : ''}`} aria-label="Primary">
          <a href="/" onClick={close}>Home</a>
          <a href="/docs" onClick={close}>Docs</a>
          <a href="/verify" onClick={close}>Verify</a>
          {WORKSPACE_ENABLED && <a href="/workspace" onClick={close}>Workspace</a>}
          <a className="lp-nav-cta" href="/app" onClick={close}>Launch app</a>
        </nav>
        <div className="lp-header-actions">
          <a className="lp-btn lp-btn-accent lp-btn-small" href="/app">Launch app</a>
          <button className="lp-menu-button" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </div>
    </header>
  )
}
