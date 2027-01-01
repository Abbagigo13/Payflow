import { Bell, FileText, ShieldCheck, UsersRound } from 'lucide-react'
import { PublicHeader } from './PublicHeader'
import { SiteFooter } from './SiteFooter'
import { GITHUB_URL } from './lib/site'

const FEATURES = [
  { icon: UsersRound, title: 'Organizations and members', body: 'Group a team under one workspace, with owner, admin, treasurer and viewer roles.' },
  { icon: Bell, title: 'Notifications', body: 'In-app alerts for payroll events, with per-member preferences and optional webhook delivery.' },
  { icon: FileText, title: 'Compliance reports', body: 'Save report summaries for a run and export them as CSV. Reports hold public facts only, never amounts.' },
  { icon: ShieldCheck, title: 'Treasury approvals', body: 'Set an approval policy and record treasurer sign-offs for a run. These records are off-chain.' },
] as const

/** Shown at /workspace on deployments that have no backend API configured: explains the module instead of a dead sign-in. */
export default function WorkspaceDisabled() {
  return (
    <div className="lp-page legal-page">
      <PublicHeader />
      <main className="legal-main">
        <article className="legal-article ws-preview">
          <p className="legal-kicker">Optional module &middot; preview</p>
          <h1>Workspace</h1>
          <p className="legal-intro">The Workspace adds team features on top of the payroll contract. It is optional: the confidential payroll flow, the verify page and the docs all work without it.</p>
          <div className="ws-preview-grid">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div className="ws-preview-card" key={title}>
                <span className="ws-preview-icon"><Icon size={18} /></span>
                <h2>{title}</h2>
                <p>{body}</p>
              </div>
            ))}
          </div>
          <div className="ws-preview-note" role="note">
            <strong>Not connected on this deployment.</strong> The Workspace runs on its own server and Postgres database, which are not hosted here, so sign-in is switched off. Payroll amounts never go to that server: they stay encrypted onchain.
          </div>
          <h2 className="ws-preview-sub">Run it locally</h2>
          <pre className="ws-preview-code"><code>{`git clone ${GITHUB_URL}.git
cd Payflow && npm install
npm run db:migrate
npm run server:dev
npm run dev   # then open /workspace`}</code></pre>
          <p><a className="lp-text-link" href="/app">Open the app</a> &middot; <a className="lp-text-link" href="/docs">Read the docs</a> &middot; <a className="lp-text-link" href={GITHUB_URL} target="_blank" rel="noreferrer">View the source</a></p>
        </article>
      </main>
      <SiteFooter />
    </div>
  )
}
