import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Eye,
  KeyRound,
  LayoutDashboard,
  Menu,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  WalletCards,
  X,
} from 'lucide-react'
import { SiteFooter } from './SiteFooter'
import { AccessTable } from './AccessTable'
import { LIMITATIONS } from './lib/accessModel'

type DocSection = {
  id: string
  label: string
}

const sections: DocSection[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'funding-flow', label: 'Funding and claims' },
  { id: 'features', label: 'Features' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'getting-started', label: 'Getting started' },
  { id: 'test-in-5-minutes', label: 'Test it in 5 minutes' },
  { id: 'using-the-dashboard', label: 'Using the dashboard' },
  { id: 'api-reference', label: 'API reference' },
  { id: 'configuration', label: 'Configuration' },
  { id: 'access-model', label: 'Who can decrypt what' },
  { id: 'security-and-limits', label: 'Security and limits' },
  { id: 'verify', label: 'Public verification' },
  { id: 'faq', label: 'FAQ' },
]

const faqs = [
  ['What exactly is encrypted?', 'Payment amounts and run totals are encrypted as euint64 handles. Run IDs, statuses, timestamps, recipient counts, and claim state remain public so the workflow can be verified.'],
  ['Who can reveal my payment?', 'Only wallets authorized by the contract ACL can decrypt a payment amount: the payroll contract, that recipient, and the administrator. Other wallets fail to decrypt. The run total, funded flag and unclaimed amount are decryptable only by the contract and the administrator.'],
  ['Can PayFlow hide wallet addresses?', 'No. Wallet addresses, timing, and transaction activity remain public blockchain metadata. PayFlow Private protects financial amounts, not full transaction anonymity.'],
  ['What happens when I claim?', 'The contract marks the payment as claimed, then transfers the encrypted amount from the payroll contract to the recipient through the confidential token. A second claim reverts.'],
  ['Is this production payroll software?', 'This is a BNB Smart Chain testnet build. It is unaudited and does not provide tax, HR, identity, or fiat payroll services.'],
]

function BrandMark() {
  return (
    <a className="lp-brand" href="/" aria-label="PayFlow Private home">
      <span className="lp-brand-mark" aria-hidden="true"><span /></span>
      <span className="lp-brand-name">PayFlow <em>Private</em></span>
    </a>
  )
}

function DocCard({ icon, title, copy }: { icon: ReactNode; title: string; copy: string }) {
  return (
    <article className="dp-card">
      <span className="dp-card-icon">{icon}</span>
      <h3>{title}</h3>
      <p>{copy}</p>
    </article>
  )
}

function FlowNode({ title, subtitle, active = false }: { title: string; subtitle: string; active?: boolean }) {
  return (
    <div className={`dp-node ${active ? 'dp-node-active' : ''}`}>
      <b>{title}</b>
      <span>{subtitle}</span>
    </div>
  )
}

function FlowArrow({ label }: { label: string }) {
  return (
    <div className="dp-arrow">
      <span>{label}</span>
      <ArrowRight size={18} />
    </div>
  )
}

function DocsPage() {
  const [mobileMenu, setMobileMenu] = useState(false)
  const [activeSection, setActiveSection] = useState('overview')
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [tocOpen, setTocOpen] = useState(false)

  useEffect(() => {
    const hash = window.location.hash.replace('#', '')
    if (sections.some((section) => section.id === hash)) {
      setActiveSection(hash)
      window.requestAnimationFrame(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
    }
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
      if (visible[0]?.target.id) setActiveSection(visible[0].target.id)
    }, { rootMargin: '-18% 0px -68% 0px', threshold: 0 })

    for (const section of sections) {
      const element = document.getElementById(section.id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [])

  const navigateToSection = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault()
    setActiveSection(id)
    setTocOpen(false)
    window.history.replaceState(null, '', id === 'overview' ? '/docs' : `/docs#${id}`)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="lp-page dp-page">
      <header className="lp-header">
        <div className="lp-header-inner">
          <BrandMark />
          <nav className={`lp-nav ${mobileMenu ? 'lp-nav-open' : ''}`}>
            <a href="/docs#how-it-works" className={activeSection === 'how-it-works' ? 'dp-nav-active' : ''} onClick={() => setMobileMenu(false)}>How it works</a>
            <a href="/docs#features" className={activeSection === 'features' ? 'dp-nav-active' : ''} onClick={() => setMobileMenu(false)}>Features</a>
            <a href="/docs#architecture" className={activeSection === 'architecture' ? 'dp-nav-active' : ''} onClick={() => setMobileMenu(false)}>Architecture</a>
            <a href="/docs#faq" className={activeSection === 'faq' ? 'dp-nav-active' : ''} onClick={() => setMobileMenu(false)}>FAQ</a>
            <a href="/verify" onClick={() => setMobileMenu(false)}>Verify</a>
            <a href="/docs" className="dp-nav-active">Docs</a>
          </nav>
          <div className="lp-header-actions">
            <a className="lp-header-link" href="/">Back to home <ArrowUpRight size={14} /></a>
            <a className="lp-btn lp-btn-accent lp-btn-small" href="/app">Launch app <ArrowRight size={14} /></a>
            <button className="lp-menu-button" aria-label="Toggle menu" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </div>
      </header>

      <div className="dp-shell">
        <aside className={`dp-sidebar ${tocOpen ? 'dp-sidebar-open' : ''}`} aria-label="On this page">
          <button type="button" className="dp-toc-toggle" aria-expanded={tocOpen} aria-controls="dp-toc-nav" onClick={() => setTocOpen(!tocOpen)}>
            <span>On this page</span><ChevronDown size={16} />
          </button>
          <span className="dp-sidebar-label">On this page</span>
          <nav id="dp-toc-nav">
            {sections.map((section) => (
              <a
                key={section.id}
                href={section.id === 'overview' ? '/docs' : `/docs#${section.id}`}
                className={activeSection === section.id ? 'dp-side-link dp-side-active' : 'dp-side-link'}
                onClick={(event) => navigateToSection(event, section.id)}
              >
                {section.label}
              </a>
            ))}
          </nav>
        </aside>

        <main className="dp-main">
          <div className="dp-main-inner">
            <section id="overview" className="dp-section">
              <span className="dp-kicker">Documentation</span>
              <h1>Confidential payroll, verifiable onchain.</h1>
              <p className="dp-lede">PayFlow Private lets a team create a payroll run, attach encrypted payment amounts to recipients, fund the run, and let each recipient claim and decrypt their own payment. Public observers can verify the workflow without seeing a single salary.</p>
              <div className="dp-diagram" aria-label="PayFlow Private system overview">
                <div className="dp-flow-row">
                  <FlowNode title="Browser dashboard" subtitle="React + Vite · /app" />
                  <FlowArrow label="read / write" />
                  <FlowNode title="Wallet + viem" subtitle="BNB testnet · chain 97" active />
                  <FlowArrow label="encrypt / permit" />
                  <FlowNode title="Zama SDK" subtitle="encrypt · decrypt · relayer" />
                </div>
                <div className="dp-flow-row dp-flow-row-spaced">
                  <FlowNode title="PrivatePayroll" subtitle="ACL · lifecycle · claims" active />
                  <FlowArrow label="settlement" />
                  <FlowNode title="Confidential token" subtitle="ERC-7984 transfers" />
                  <FlowArrow label="finality" />
                  <FlowNode title="BNB Smart Chain" subtitle="public metadata + events" />
                </div>
              </div>
              <ul className="dp-bullets">
                <li>Payment amounts are stored as encrypted <code>euint64</code> handles and never appear in events or public views.</li>
                <li>Only the contract, recipient, and administrator receive ACL access to a payment handle.</li>
                <li>Funding pulls the encrypted run total via <code>confidentialTransferFrom</code>; claims transfer encrypted value via <code>confidentialTransfer</code>.</li>
                <li>Wallet addresses, timing, statuses, and claim counts remain public so settlement stays verifiable.</li>
              </ul>
            </section>

            <section id="how-it-works" className="dp-section">
              <span className="dp-kicker">How it works</span>
              <h2>A private payment path in four moves.</h2>
              <p>The workflow stays familiar for administrators and recipients. Encryption happens in the browser before amounts reach the chain, and decryption access is controlled by the contract ACL.</p>
              <div className="dp-steps">
                <article className="dp-step"><span>01</span><h3>Create a payroll run</h3><p>The administrator creates a Draft run onchain. Only the administrator can add recipients, approve, fund, or cancel.</p></article>
                <article className="dp-step"><span>02</span><h3>Encrypt and add payments</h3><p>The frontend encrypts each amount with <code>@fhevm/sdk</code> and submits it with an input proof. The contract stores the handle and updates the encrypted run total.</p></article>
                <article className="dp-step"><span>03</span><h3>Approve and fund</h3><p>Approval locks the run. Funding is two steps: the payroll contract pulls the encrypted total, the administrator checks the encrypted funded flag, and only then opens claims. See Funding and claims below.</p></article>
                <article className="dp-step"><span>04</span><h3>Claim and reveal</h3><p>A recipient claims their payment, transferring the encrypted value to their wallet. Revealing requests a signed Zama decryption permit.</p></article>
              </div>
              <ul className="dp-bullets">
                <li>Duplicate recipients are rejected during <code>addPayment</code>; duplicate claims revert in <code>claim</code>.</li>
                <li>Payments cannot be added after approval, and cancelled runs cannot be claimed.</li>
                <li>A run becomes <code>Completed</code> automatically when every recipient has claimed.</li>
                <li>Recipient addresses, run status and claim state are public. Payment amounts are encrypted.</li>
              </ul>
            </section>

            <section id="funding-flow" className="dp-section">
              <span className="dp-kicker">Funding and claims</span>
              <h2>Fund, verify, then open claims.</h2>
              <p>The token never reverts on an insufficient balance: it moves 0 instead. Because the contract cannot read an encrypted result, funding is split so a failed attempt never wastes a run.</p>
              <div className="dp-steps">
                <article className="dp-step"><span>01</span><h3>Submit funding</h3><p>The administrator approves the payroll contract on the token for 1 hour, then calls <code>fundPayrollRun</code>. The run stays <code>Approved</code>. The app revokes the approval afterwards.</p></article>
                <article className="dp-step"><span>02</span><h3>Verify the flag</h3><p>The administrator decrypts the encrypted funded flag from <code>getFundedFlag</code>. If it is false, top up and fund again. Repeated calls never double-charge.</p></article>
                <article className="dp-step"><span>03</span><h3>Open claims</h3><p>Only when the flag is true the app calls <code>openClaims</code>. The status becomes <code>Funded</code> and a 90-day claim window starts.</p></article>
                <article className="dp-step"><span>04</span><h3>Claim, reclaim or cancel</h3><p>Recipients claim within 90 days. Afterwards the administrator can call <code>reclaimUnclaimed</code> and the status becomes <code>Expired</code>. A Draft or Approved run can be cancelled and anything held is refunded.</p></article>
              </div>
            </section>

            <section id="features" className="dp-section">
              <span className="dp-kicker">Features</span>
              <h2>Built around the privacy boundary.</h2>
              <p>Encryption is the product, not a visual overlay. The frontend makes the boundary legible while the contract enforces it.</p>
              <div className="dp-card-grid">
                <DocCard icon={<ShieldCheck size={19} />} title="Encrypted amounts" copy="Payment values remain encrypted in contract storage and masked in public views." />
                <DocCard icon={<KeyRound size={19} />} title="Recipient-scoped access" copy="Only wallets authorized by the contract ACL can decrypt a payment: the contract, the recipient and the administrator." />
                <DocCard icon={<CheckCircle2 size={19} />} title="Duplicate-claim protection" copy="Claim state is recorded before settlement and a second claim is rejected." />
                <DocCard icon={<ReceiptText size={19} />} title="Public lifecycle" copy="Draft, Approved, Funded, Completed, Cancelled and Expired states stay legible onchain." />
                <DocCard icon={<Banknote size={19} />} title="Confidential settlement" copy="Funding and claims move encrypted value through an ERC-7984 token adapter." />
                <DocCard icon={<Eye size={19} />} title="Authorized reveal" copy="Authorized wallets sign a Zama decryption permit to view an amount." />
              </div>
            </section>

            <section id="architecture" className="dp-section">
              <span className="dp-kicker">Architecture</span>
              <h2>Public settlement. Private financial state.</h2>
              <p>The frontend is a static Vite + React app with no server or database. Reads, writes, encrypted inputs, and decryption permits go through viem and the Zama SDK. The contract layer is Hardhat 3 + Solidity on BNB Smart Chain testnet.</p>
              <div className="dp-diagram" aria-label="PayFlow Private architecture diagram">
                <div className="dp-flow-row">
                  <FlowNode title="Browser dashboard" subtitle="React + Vite · /app" />
                  <FlowArrow label="read / write" />
                  <FlowNode title="Wallet + viem" subtitle="BNB testnet · chain 97" active />
                  <FlowArrow label="encrypt / permit" />
                  <FlowNode title="Zama SDK" subtitle="FHEVM relayer" />
                </div>
                <div className="dp-flow-row dp-flow-row-spaced">
                  <FlowNode title="PrivatePayroll" subtitle="encrypted records + ACL" active />
                  <FlowArrow label="confidential transfer" />
                  <FlowNode title="Confidential token" subtitle="ERC-7984 adapter" />
                  <FlowArrow label="events" />
                  <FlowNode title="Public activity" subtitle="metadata only" />
                </div>
              </div>
              <ul className="dp-bullets">
                <li>The browser dashboard calls the injected wallet and viem clients. It never handles private keys or seed phrases.</li>
                <li>Contract reads load runs from <code>nextRunId</code>, <code>getPayrollRun</code>, and <code>getRecipients</code>.</li>
                <li>Contract writes submit create, add payment, approve, cancel, fund, open claims, claim and reclaim transactions, each waiting for a receipt.</li>
                <li>Encrypted amounts are handled as <code>euint64</code>; public events expose only run IDs, recipients, counts, statuses, and funding references.</li>
                <li>Demo mode uses local in-memory data when no wallet or contract address is configured.</li>
              </ul>
            </section>

            <section id="getting-started" className="dp-section">
              <span className="dp-kicker">Getting started</span>
              <h2>From clone to confidential payroll.</h2>
              <p>Run the local FHEVM tests, start the frontend, and connect a wallet on BNB testnet when you are ready to use live mode.</p>
              <div className="lp-terminal dp-terminal">
                <div className="lp-terminal-bar"><span /><span /><span /><small>payflow-private</small></div>
                <div className="lp-terminal-body">
                  <div><span className="lp-term-prompt">$</span><span>npm ci</span></div>
                  <div><span className="lp-term-prompt">$</span><span>npm run contracts:test</span></div>
                  <div className="lp-term-output"><CheckCircle2 size={13} /> 28 passing</div>
                  <div><span className="lp-term-prompt">$</span><span>npm run dev</span></div>
                  <div className="lp-term-output"><span className="lp-live-dot" /> localhost:5173</div>
                </div>
              </div>
              <ul className="dp-bullets">
                <li>Copy <code>.env.example</code> to <code>.env.local</code>. Leave <code>VITE_PAYFLOW_PAYROLL_ADDRESS</code> empty for demo mode.</li>
                <li>For live mode, set the payroll address, RPC URL, and deployment block in <code>.env.local</code>.</li>
                <li>See <code>setup.md</code> and <code>deployment.md</code> in the project root for full instructions.</li>
              </ul>
            </section>

            <section id="test-in-5-minutes" className="dp-section">
              <span className="dp-kicker">For reviewers</span>
              <h2>Test it in 5 minutes.</h2>
              <p>You need two wallets on BNB testnet: the administrator and a recipient. Get testnet BNB for gas from the BNB testnet faucet (<span className="dp-placeholder">[faucet link placeholder]</span>).</p>
              <ol className="dp-bullets dp-ordered">
                <li>Open <a href="/app">/app</a> and connect the administrator wallet.</li>
                <li>Click <strong>Get test tokens</strong> to mint and wrap cUSDCMock.</li>
                <li>Create a run, add a payment for the recipient address, then approve the run.</li>
                <li>Fund the run, confirm each wallet prompt, then wait for claims to open.</li>
                <li>Connect the recipient wallet, claim the payment, and reveal your amount.</li>
                <li>Open <a href="/verify">/verify</a> to see the public view of the same run.</li>
              </ol>
            </section>

            <section id="using-the-dashboard" className="dp-section">
              <span className="dp-kicker">Using the dashboard</span>
              <h2>Two views, one ACL boundary.</h2>
              <p>The dashboard at <code>/app</code> has an administrator workspace and a recipient view. Use the role toggle in the top bar or the mobile bottom navigation to switch.</p>
              <div className="dp-split-cards">
                <article className="dp-panel-card">
                  <span className="dp-card-icon"><LayoutDashboard size={19} /></span>
                  <h3>Administrator</h3>
                  <p>Connect the administrator wallet on BNB testnet, create a run, add encrypted payments, approve, fund, open claims, reclaim after expiry, and cancel runs before claims open. The activity panel shows public events only.</p>
                </article>
                <article className="dp-panel-card">
                  <span className="dp-card-icon"><WalletCards size={19} /></span>
                  <h3>Recipient</h3>
                  <p>Connect the recipient wallet to see runs that include that address. Claim funded payments and decrypt your own amount through a signed decryption permit.</p>
                </article>
              </div>
              <ul className="dp-bullets">
                <li>Wrong network or missing contract address blocks live actions with explicit feedback.</li>
                <li>Demo mode remains available without an injected wallet or configured contract.</li>
                <li>The Workspace at <code>/workspace</code> is an optional module that needs the backend API. Its roles and approvals are off-chain.</li>
                <li>Every live transaction shows pending and error states and links to BscScan on success.</li>
              </ul>
            </section>

            <section id="api-reference" className="dp-section">
              <span className="dp-kicker">API reference</span>
              <h2>Contract surface.</h2>
              <p>Core functions on <code>PrivatePayroll.sol</code>. ABI definitions and client helpers live in <code>src/lib/privatePayroll.ts</code>.</p>
              <div className="dp-table-wrap">
                <table className="dp-table">
                  <thead><tr><th>Function</th><th>Access</th><th>Behavior</th></tr></thead>
                  <tbody>
                    <tr><td><code>createPayrollRun()</code></td><td>Admin</td><td>Creates a Draft run and emits <code>PayrollRunCreated</code>.</td></tr>
                    <tr><td><code>addPayment(runId, recipient, encryptedAmount, inputProof)</code></td><td>Admin · Draft</td><td>Stores an encrypted payment, updates the encrypted run total, and grants recipient/admin ACL access.</td></tr>
                    <tr><td><code>approvePayrollRun(runId)</code></td><td>Admin · Draft</td><td>Locks the run after at least one recipient is added.</td></tr>
                    <tr><td><code>fundPayrollRun(runId, fundingReference)</code></td><td>Admin · Approved</td><td>Pulls the still-missing part of the encrypted total and stores the encrypted funded flag. The run stays Approved; repeat calls never double-charge.</td></tr>
                    <tr><td><code>openClaims(runId)</code></td><td>Admin · Approved</td><td>After funding was submitted, sets the status to Funded and starts the 90-day claim window.</td></tr>
                    <tr><td><code>claim(runId)</code></td><td>Recipient · Funded</td><td>Marks the payment claimed and transfers the encrypted amount to the recipient.</td></tr>
                    <tr><td><code>reclaimUnclaimed(runId)</code></td><td>Admin · Funded, after deadline</td><td>Returns what was not claimed and sets the status to Expired.</td></tr>
                    <tr><td><code>cancelPayrollRun(runId)</code></td><td>Admin · Draft/Approved</td><td>Cancels a run before claims open and refunds anything held.</td></tr>
                    <tr><td><code>getEncryptedPayment(runId, recipient)</code></td><td>View</td><td>Returns the encrypted payment handle.</td></tr>
                    <tr><td><code>isFundingSubmitted(runId)</code></td><td>View</td><td>Whether funding was submitted (it may still be unfunded).</td></tr>
                    <tr><td><code>hasClaimed(runId, recipient)</code></td><td>View</td><td>Returns public claim state for an existing payment.</td></tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section id="configuration" className="dp-section">
              <span className="dp-kicker">Configuration</span>
              <h2>Environment and network.</h2>
              <p>Frontend values are browser-visible. Deploy secrets stay in the deploy shell or CI secret store.</p>
              <div className="dp-table-wrap">
                <table className="dp-table">
                  <thead><tr><th>Variable</th><th>Scope</th><th>Purpose</th></tr></thead>
                  <tbody>
                    <tr><td><code>VITE_PAYFLOW_PAYROLL_ADDRESS</code></td><td>Frontend</td><td>Deployed PrivatePayroll address. Empty enables demo mode.</td></tr>
                    <tr><td><code>VITE_BNB_TESTNET_RPC_URL</code> (and <code>_2</code>, <code>_3</code>)</td><td>Frontend</td><td>Read RPC for BNB testnet, with optional fallbacks used in order.</td></tr>
                    <tr><td><code>VITE_SEPOLIA_RPC_URL</code></td><td>Frontend</td><td>Optional Ethereum Sepolia RPC. The Zama SDK verifies the FHE public key against a contract on Sepolia.</td></tr>
                    <tr><td><code>VITE_API_URL</code></td><td>Frontend</td><td>Optional Workspace backend. When unset in production, the Workspace link is hidden.</td></tr>
                    <tr><td><code>VITE_PAYFLOW_DEPLOY_BLOCK</code></td><td>Frontend</td><td>Bounds event scans for the activity feed.</td></tr>
                    <tr><td><code>VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS</code></td><td>Frontend</td><td>Confidential token reference address.</td></tr>
                    <tr><td><code>BNB_TESTNET_RPC_URL</code></td><td>Deploy shell</td><td>Hardhat network RPC for chain 97.</td></tr>
                    <tr><td><code>BNB_TESTNET_PRIVATE_KEY</code></td><td>Deploy shell</td><td>Deployer/administrator key. Never expose to the browser.</td></tr>
                    <tr><td><code>PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS</code></td><td>Deploy shell</td><td>Token address passed to the PrivatePayroll constructor.</td></tr>
                  </tbody>
                </table>
              </div>
              <ul className="dp-bullets">
                <li>Network: BNB Smart Chain testnet · chain ID <code>97</code> · explorer <code>testnet.bscscan.com</code>.</li>
                <li>Hardhat network name: <code>bnbTestnet</code>; local tests use chain ID <code>31337</code> with the FHEVM plugin.</li>
              </ul>
            </section>

            <section id="access-model" className="dp-section">
              <span className="dp-kicker">Access model</span>
              <h2>Who can decrypt what.</h2>
              <p>Access is enforced by Zama&rsquo;s ACL on every encrypted handle, not by the interface.</p>
              <AccessTable variant="docs" />
            </section>

            <section id="security-and-limits" className="dp-section">
              <span className="dp-kicker">Security and limits</span>
              <h2>What is protected, and what is not.</h2>
              <p>PayFlow Private protects payment amounts with contract ACL permissions. It does not provide full transaction anonymity.</p>
              <ul className="dp-bullets">
                <li><strong>Protected:</strong> payment amounts, run totals, ACL-controlled decryption, duplicate-claim prevention, and plaintext-free events.</li>
                <li><strong>Public:</strong> wallet addresses, transaction timing, run status, recipient counts, claimed counts, and funding references.</li>
                <li><strong>Testnet only:</strong> the contract is unaudited. Local tests use a mock token that mirrors the ERC-7984 interface; the app targets the cUSDCMock token on BNB testnet, so live flows must be tested on that network.</li>
                <li><strong>Trust assumption:</strong> the administrator is trusted to manage runs, is granted decrypt access by design, and must confirm the funded flag before opening claims.</li>
                <li><strong>Key safety:</strong> private keys never enter the frontend; <code>VITE_*</code> values are browser-visible.</li>
              </ul>
              <div className="dp-callout"><CircleAlert size={17} /><span>Do not use production funds or real payroll data with this testnet build.</span></div>
            </section>

            <section id="verify" className="dp-section">
              <span className="dp-kicker">Public verification</span>
              <h2>Check a run without a wallet.</h2>
              <p>The <a href="/verify">verification page</a> reads a run straight from the chain: status, counts, events with BscScan links, and the encrypted handles. An access checker asks Zama&rsquo;s ACL contract whether any address may decrypt a handle. No amounts are shown because none are public. You can also export the run as a CSV of public data.</p>
              <h3>Known limitations and trust assumptions</h3>
              <ul className="dp-bullets">
                {LIMITATIONS.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>

            <section id="faq" className="dp-section dp-section-last">
              <span className="dp-kicker">FAQ</span>
              <h2>Questions, answered.</h2>
              <div className="dp-faq-list">
                {faqs.map(([question, answer], index) => (
                  <div className={`dp-faq-item ${openFaq === index ? 'dp-faq-open' : ''}`} key={question}>
                    <button onClick={() => setOpenFaq(openFaq === index ? null : index)} aria-expanded={openFaq === index}>
                      <span>{question}</span>
                      <ChevronDown size={18} />
                    </button>
                    {openFaq === index && <p>{answer}</p>}
                  </div>
                ))}
              </div>
              <div className="dp-docs-footer">
                <div>
                  <span className="dp-card-icon"><Sparkles size={18} /></span>
                  <div><b>Ready to try the flow?</b><small>Open the dashboard and connect on BNB testnet, or explore demo mode.</small></div>
                </div>
                <a className="lp-btn lp-btn-accent" href="/app">Open the app <ArrowRight size={15} /></a>
              </div>
            </section>
          </div>
        </main>
      </div>
      <SiteFooter />
    </div>
  )
}

export default DocsPage
