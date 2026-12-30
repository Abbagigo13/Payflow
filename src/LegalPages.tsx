import { CircleAlert } from 'lucide-react'
import { SiteFooter } from './SiteFooter'
import { CONTACT_EMAIL, GITHUB_URL, WORKSPACE_ENABLED } from './lib/site'

const LAST_UPDATED = 'December 30, 2026'

function LegalHeader() {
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
          <a className="lp-btn lp-btn-accent lp-btn-small" href="/app">Launch app</a>
        </nav>
      </div>
    </header>
  )
}

function LegalLayout({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="lp-page legal-page">
      <LegalHeader />
      <main className="legal-main">
        <article className="legal-article">
          <p className="legal-kicker">Legal</p>
          <h1>{title}</h1>
          <p className="legal-updated">Last updated: {LAST_UPDATED}</p>
          <div className="legal-banner" role="note"><CircleAlert size={16} /><span>Testnet prototype. Not legal, financial or tax advice. Have counsel review before any mainnet use.</span></div>
          <p className="legal-intro">{intro}</p>
          {children}
        </article>
      </main>
      <SiteFooter />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="legal-section"><h2>{title}</h2>{children}</section>
}

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy" intro="PayFlow Private is open-source software that runs in your browser and talks to public blockchain infrastructure. This policy describes the data that this project and the services it depends on can see.">
      <Section title="1. Public blockchain data">
        <p>Wallet addresses, transactions, contract calls, run statuses, recipient counts, claim status, timestamps and event logs are public on BNB Smart Chain testnet. Anyone can read them and they cannot be deleted.</p>
        <p>Payment amounts are stored on-chain as encrypted handles. This project never stores a plaintext payment amount. The encrypted handle itself is public, but it reveals nothing without a decryption permission. Transfers between addresses are visible on-chain; only the amounts are hidden.</p>
      </Section>
      <Section title="2. What the app stores in your browser">
        <p>The main app at <code>/app</code> does not write anything to browser storage. If you have also used the optional Workspace, the app reads the Workspace session token from <code>localStorage</code> to check treasury approvals.</p>
        <p>The optional <code>/workspace</code> page stores a session token and your selected organisation in <code>localStorage</code> until you sign out. Your wallet provider and other third-party libraries may keep their own browser storage, which this project does not control.</p>
      </Section>
      <Section title="3. Optional Workspace backend">
        <p>The Workspace is an optional module and is only available when the operator of a deployment runs the backend. When it is used, the backend database stores:</p>
        <ul>
          <li>Sign-in nonces and sessions (a hash of the session token, your wallet address and expiry).</li>
          <li>Organisations you create and their members (wallet address, role and an optional email address).</li>
          <li>Notification preferences, notifications and their delivery status.</li>
          <li>Compliance reports (title, period and a public-metadata summary).</li>
          <li>Treasury policies and approval requests (action type, run id, who requested and approved).</li>
        </ul>
        <p>The database is not designed to hold payroll amounts, and the API rejects report and approval payloads that contain amount-like fields. Treat the Workspace as unaudited testnet software and do not enter real payroll data.</p>
        <p>Role checks and treasury approvals in the Workspace live in this off-chain database and are not enforced by the smart contract.</p>
      </Section>
      <Section title="4. Third parties that can see your requests">
        <p>Using the app sends requests, which include your IP address, to services outside this project:</p>
        <ul>
          <li>BNB Smart Chain testnet RPC providers, for reading chain data and submitting transactions.</li>
          <li>An Ethereum Sepolia RPC provider, which the app uses to verify Zama&rsquo;s FHE public key.</li>
          <li>Zama&rsquo;s relayer and key services, which process encryption and decryption requests.</li>
          <li>Your wallet provider (for example MetaMask, OKX Wallet or WalletConnect).</li>
          <li>The hosting provider that serves the site.</li>
          <li>Optional email and webhook providers, when a deployment enables Workspace notifications.</li>
        </ul>
        <p>Each of these has its own privacy practices. This project does not control them.</p>
      </Section>
      <Section title="5. Retention">
        <p>On-chain data is permanent. Sign-in nonces last 10 minutes and Workspace sessions last 7 days. Other Workspace records are kept until the organisation owner removes them or the deployment operator deletes the database. Browser storage stays until you sign out or clear it.</p>
      </Section>
      <Section title="6. Your rights">
        <p>Depending on where you live you may have rights to access, correct or delete personal data held about you. For Workspace data, contact the operator of the deployment you used. We cannot erase or alter public blockchain data.</p>
      </Section>
      <Section title="7. Children">
        <p>This software is not intended for anyone under 18 and we do not knowingly collect data from children.</p>
      </Section>
      <Section title="8. Contact and changes">
        <p>Questions about this policy: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Source code and issue tracker: <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub</a>.</p>
        <p>We may update this policy as the project changes. The date at the top shows the latest version.</p>
      </Section>
    </LegalLayout>
  )
}

export function TermsPage() {
  return (
    <LegalLayout title="Terms of Service" intro="By using PayFlow Private you agree to these terms. If you do not agree, do not use the software.">
      <Section title="1. What this is">
        <p>PayFlow Private is software for confidential payroll on BNB Smart Chain testnet. It is a prototype, provided as is. It is non-custodial: the project never holds your keys or funds. You sign every transaction with your own wallet.</p>
      </Section>
      <Section title="2. Testnet only">
        <p>The deployment runs on a test network. Test tokens have no monetary value, the network can be reset or stop working at any time, and data on it can disappear. Do not use real funds or real payroll data.</p>
      </Section>
      <Section title="3. Your responsibilities">
        <ul>
          <li>Verify every address and amount before you sign a transaction. Transactions cannot be reversed.</li>
          <li>Keep the administrator wallet key safe. A single administrator wallet controls a payroll run.</li>
          <li>Recipients must claim within the claim window of 90 days after claims open. After that, the administrator can reclaim whatever was not claimed.</li>
          <li>You are responsible for taxes, employment, reporting and any laws that apply to your use.</li>
        </ul>
      </Section>
      <Section title="4. Risks">
        <p>The smart contract has not been independently audited and may contain bugs. Confidential computation relies on third-party technology that may change or fail. The contract trusts the administrator to confirm that funding succeeded before opening claims. You use the software at your own risk.</p>
      </Section>
      <Section title="5. Acceptable use">
        <p>Do not use the software to break the law, to evade sanctions, to attack the network or other users, or to pay for unlawful activity. Do not try to interfere with or overload the service.</p>
      </Section>
      <Section title="6. Open-source license">
        <p>The source code is released under the MIT License. See the <a href={`${GITHUB_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">LICENSE file</a> for the terms that apply to the code.</p>
      </Section>
      <Section title="7. Third-party technology">
        <p>The project uses Zama FHEVM and BNB Smart Chain. These are used without endorsement, and PayFlow Private is not affiliated with Zama or BNB Chain. Their own terms apply to their services.</p>
      </Section>
      <Section title="8. Disclaimers and limitation of liability">
        <p>The software is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties of any kind, to the fullest extent permitted by law. The project contributors are not liable for any loss of funds, data, profits or any indirect or consequential damages arising from your use of the software.</p>
      </Section>
      <Section title="9. Governing law">
        <p className="legal-placeholder">[PLACEHOLDER: governing law and venue to be chosen by the project owner before any production use.]</p>
      </Section>
      <Section title="10. Changes and contact">
        <p>We may update these terms as the project changes. Continued use means you accept the updated terms. Contact: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>
        {!WORKSPACE_ENABLED && <p>The optional Workspace module is not enabled on this deployment.</p>}
      </Section>
    </LegalLayout>
  )
}
