import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { formatUnits, isAddress, parseUnits, type Address } from 'viem'
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CircleHelp,
  Clipboard,
  Clock3,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Gem,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
  UsersRound,
  WalletCards,
  X,
  Zap,
} from 'lucide-react'
import DocsPage from './DocsPage'
import LandingPage from './LandingPage'
import WalletConnectModal from './WalletConnectModal'
import { explorerAddressUrl, explorerTransactionUrl, shortAddress } from './lib/chain'
import {
  addPaymentOnChain,
  approvePayrollRunOnChain,
  cancelPayrollRunOnChain,
  claimPaymentOnChain,
  createPayrollRunOnChain,
  fundPayrollRunOnChain,
  hasConfiguredPayrollAddress,
  payrollContractAddress,
  readOnChainActivity,
  readOnChainRecipientPayments,
  readOnChainRun,
  readOnChainRuns,
  revealPaymentOnChain,
  type OnChainActivity,
  type OnChainPayrollRun,
  type OnChainRecipientPayment,
} from './lib/privatePayroll'
import {
  connectBrowserWallet,
  disconnectBrowserWallet,
  getWalletChainId,
  isExpectedChain,
  onWalletAccountsChanged,
  onWalletChainChanged,
  reconnectBrowserWallet,
  switchToPayflowChain,
  type WalletConnection,
  type WalletId,
} from './lib/wallet'
import type { PublicClient, WalletClient } from 'viem'

type Role = 'admin' | 'recipient'
type RunStatus = 'Draft' | 'Approved' | 'Funded' | 'Completed' | 'Cancelled'
type PaymentStatus = 'Claimable' | 'Claimed' | 'Pending' | 'Cancelled'

type PayrollRun = {
  id: string
  name: string
  status: RunStatus
  recipients: number
  claimed: number
  created: string
  date: string
  chainRunId?: number
  recipientAddresses?: Address[]
}

type ActivityItem = {
  title: string
  detail: string
  time: string
  icon: 'funded' | 'claimed' | 'approved'
  txHash?: string
}

type Payment = {
  id: string
  run: string
  date: string
  status: PaymentStatus
  amount: string
  tx: string
  chainRunId?: number
}

function formatRunDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

function mapOnChainRun(run: OnChainPayrollRun): PayrollRun {
  const created = formatRunDate(run.createdAt)
  return {
    id: `RUN-${String(run.runId).padStart(4, '0')}`,
    name: `Payroll run #${run.runId}`,
    status: run.status,
    recipients: run.recipientCount,
    claimed: run.claimedCount,
    created,
    date: created,
    chainRunId: run.runId,
    recipientAddresses: run.recipients,
  }
}

function mapOnChainPayment(payment: OnChainRecipientPayment): Payment {
  const status: PaymentStatus = payment.claimed
    ? 'Claimed'
    : payment.status === 'Funded'
      ? 'Claimable'
      : payment.status === 'Cancelled'
        ? 'Cancelled'
        : 'Pending'
  return {
    id: `P-${payment.runId}`,
    run: `Payroll run #${payment.runId}`,
    date: formatRunDate(payment.createdAt),
    status,
    amount: '',
    tx: '',
    chainRunId: payment.runId,
  }
}

function mapOnChainActivity(activity: OnChainActivity): ActivityItem {
  return {
    title: activity.title,
    detail: activity.detail,
    time: activity.time,
    icon: activity.icon,
    txHash: activity.txHash,
  }
}

function formatTokenAmount(value: bigint): string {
  return `${Number(formatUnits(value, 6)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} cUSDT`
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    const shortMessage = (error as { shortMessage?: string }).shortMessage
    return shortMessage || error.message.split('\n')[0]
  }
  return 'Transaction failed'
}

const initialRuns: PayrollRun[] = [
  { id: 'RUN-2048', name: 'December contributors', status: 'Funded', recipients: 12, claimed: 8, created: 'Dec 08, 2026', date: 'Dec 15, 2026' },
  { id: 'RUN-2047', name: 'Protocol design team', status: 'Completed', recipients: 4, claimed: 4, created: 'Nov 28, 2026', date: 'Dec 01, 2026' },
  { id: 'RUN-2046', name: 'Launch support', status: 'Approved', recipients: 7, claimed: 0, created: 'Nov 21, 2026', date: 'Dec 20, 2026' },
  { id: 'RUN-2045', name: 'Community stewards', status: 'Draft', recipients: 9, claimed: 0, created: 'Nov 18, 2026', date: 'Dec 22, 2026' },
]

const initialActivities: ActivityItem[] = [
  { title: 'Payment claimed', detail: 'Recipient A · RUN-2048', time: '18 min ago', icon: 'claimed' },
  { title: 'Payroll run funded', detail: 'December contributors', time: '42 min ago', icon: 'funded' },
  { title: 'Payroll run approved', detail: 'Launch support · 7 recipients', time: '2 hr ago', icon: 'approved' },
]

const initialPayments: Payment[] = [
  { id: 'P-2048-A', run: 'December contributors', date: 'Dec 15, 2026', status: 'Claimable', amount: '2,400.00 cUSDT', tx: '0x8c...a91f' },
  { id: 'P-2047-A', run: 'Protocol design team', date: 'Dec 01, 2026', status: 'Claimed', amount: '1,850.00 cUSDT', tx: '0x17...d20e' },
]

function BrandMark({ inverted = false }: { inverted?: boolean }) {
  return (
    <a className={`brand ${inverted ? 'brand-inverted' : ''}`} href="/" aria-label="PayFlow Private home">
      <span className="brand-mark" aria-hidden="true"><span /></span>
      <span className="brand-name">PayFlow <b>Private</b></span>
    </a>
  )
}

function IconBox({ children, tone = 'indigo' }: { children: ReactNode; tone?: 'indigo' | 'privacy' | 'success' | 'warning' | 'neutral' }) {
  return <span className={`icon-box icon-box-${tone}`}>{children}</span>
}

function PrivacyBadge({ children = 'Encrypted' }: { children?: ReactNode }) {
  return <span className="privacy-badge"><ShieldCheck size={13} /> {children}</span>
}

function StatusBadge({ status }: { status: RunStatus | Payment['status'] }) {
  const tone = status === 'Completed' || status === 'Claimed' ? 'success' : status === 'Funded' || status === 'Claimable' ? 'privacy' : status === 'Approved' ? 'indigo' : 'neutral'
  return <span className={`status-badge status-${tone}`}><span className="status-dot" />{status}</span>
}

function Button({ children, variant = 'primary', size = 'md', icon, onClick, href, type = 'button', disabled = false }: {
  children: ReactNode
  variant?: 'primary' | 'secondary' | 'ghost' | 'soft'
  size?: 'sm' | 'md' | 'lg'
  icon?: ReactNode
  onClick?: () => void
  href?: string
  type?: 'button' | 'submit'
  disabled?: boolean
}) {
  const className = `button button-${variant} button-${size}`
  if (href) return <a className={className} href={href}>{children}{icon}</a>
  return <button className={className} onClick={onClick} type={type} disabled={disabled}>{children}{icon}</button>
}

function LegacyLandingPage() {
  const [mobileMenu, setMobileMenu] = useState(false)
  const [faqOpen, setFaqOpen] = useState<number | null>(0)
  const faqs = [
    ['What exactly is encrypted?', 'Payment amounts and balances are encrypted. Run IDs, statuses, timestamps, and transaction metadata remain public so the workflow can be verified.'],
    ['Who can see my payment?', 'Only the wallet authorized for that payment can reveal it in the intended flow. The demo makes that permission boundary visible without asking users to understand FHE.'],
    ['Can PayFlow Private make wallet addresses anonymous?', 'No. Wallet addresses, timing, and transaction activity remain public blockchain metadata. PayFlow Private protects financial amounts, not full transaction anonymity.'],
    ['Is this production payroll software?', 'This first release is a BNB Smart Chain testnet demo for the Zama Developer Program. It does not provide tax, HR, identity, or fiat payroll services.'],
  ]

  return (
    <div className="marketing-page">
      <div className="grain" />
      <header className="site-header container">
        <BrandMark />
        <nav className={`site-nav ${mobileMenu ? 'site-nav-open' : ''}`}>
          <a href="#how-it-works" onClick={() => setMobileMenu(false)}>How it works</a>
          <a href="#features" onClick={() => setMobileMenu(false)}>Features</a>
          <a href="#architecture" onClick={() => setMobileMenu(false)}>Architecture</a>
          <a href="#documentation" onClick={() => setMobileMenu(false)}>Documentation</a>
        </nav>
        <div className="header-actions">
          <a className="header-link" href="/app">Open app <ArrowUpRight size={15} /></a>
          <Button href="/app" size="sm" icon={<ArrowRight size={15} />}>Connect wallet</Button>
          <button className="mobile-menu-button" aria-label="Toggle menu" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </header>

      <main>
        <section className="hero container">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-line" /> Private payroll, onchain</div>
            <h1>Pay people onchain without publishing their <em>salaries.</em></h1>
            <p className="hero-lede">PayFlow Private keeps compensation encrypted while your payment workflow stays verifiable on BNB Smart Chain.</p>
            <div className="hero-actions">
              <Button href="/app" size="lg" icon={<ArrowRight size={18} />}>Open the demo</Button>
              <a className="text-link" href="#how-it-works">See how it works <ArrowDownToLine size={16} /></a>
            </div>
            <div className="hero-note"><span className="live-dot" /> Running on BNB Smart Chain testnet <span className="note-separator" /> Built with Zama FHE</div>
          </div>
          <div className="hero-visual" aria-label="Encrypted payment flow illustration">
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="flow-card flow-card-payer">
              <div className="flow-card-top"><IconBox tone="indigo"><WalletCards size={18} /></IconBox><span>From treasury</span></div>
              <strong>Company wallet</strong>
              <span className="mono muted">0x71...A91C</span>
            </div>
            <div className="flow-line flow-line-top"><span /></div>
            <div className="encrypted-core">
              <div className="core-halo" />
              <div className="core-icon"><LockKeyhole size={24} /></div>
              <PrivacyBadge />
              <strong>Encrypted amount</strong>
              <span>Visible state: funded</span>
              <b>Hidden state: salary</b>
            </div>
            <div className="flow-line flow-line-bottom"><span /></div>
            <div className="flow-card flow-card-recipient">
              <div className="flow-card-top"><IconBox tone="success"><UsersRound size={18} /></IconBox><span>To recipient</span></div>
              <strong>Contributor wallet</strong>
              <span className="mono muted">0xA1...11CE</span>
            </div>
            <div className="visual-caption"><span className="caption-dot" /> Public settlement <span className="caption-divider" /> <ShieldCheck size={13} /> Private amount</div>
          </div>
        </section>

        <section className="trust-strip container">
          <span className="trust-label">Built for onchain teams that need</span>
          <span><ShieldCheck size={16} /> Private compensation</span>
          <span><CheckCircle2 size={16} /> Verifiable settlement</span>
          <span><KeyRound size={16} /> Selective access</span>
        </section>

        <section className="section section-problem container-wide">
          <div className="section-heading split-heading">
            <div><div className="eyebrow"><span className="eyebrow-line" /> The public payroll problem</div><h2>Your payment history should not be your compensation history.</h2></div>
            <p>Public chains make settlement easy to verify. They also make every amount easy to inspect. PayFlow Private separates the proof of payment from the exposure of a person’s salary.</p>
          </div>
          <div className="problem-grid">
            <div className="problem-card public-card">
              <div className="problem-card-header"><span className="problem-kicker danger-kicker"><Eye size={14} /> Public by default</span><span className="mono muted">NORMAL TRANSFER</span></div>
              <div className="public-table"><div><span>Recipient</span><b>0xA1...11CE</b></div><div><span>Amount</span><b className="danger-text">7,500.00 USDT</b></div><div><span>Pattern</span><b>Monthly contributor</b></div></div>
              <div className="problem-callout danger-callout"><CircleAlert size={16} /><span>Anyone can estimate a contributor’s rate and follow future payments.</span></div>
            </div>
            <div className="problem-card private-card">
              <div className="problem-card-header"><span className="problem-kicker privacy-kicker"><ShieldCheck size={14} /> Private by design</span><span className="mono muted">PAYFLOW PRIVATE</span></div>
              <div className="public-table"><div><span>Recipient</span><b>0xA1...11CE</b></div><div><span>Amount</span><b className="privacy-text"><LockKeyhole size={14} /> Encrypted amount</b></div><div><span>Pattern</span><b>Authorized only</b></div></div>
              <div className="problem-callout privacy-callout"><ShieldCheck size={16} /><span>Settlement stays verifiable while the sensitive amount stays private.</span></div>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="section container">
          <div className="section-heading centered-heading"><div className="eyebrow"><span className="eyebrow-line" /> A calmer payment flow</div><h2>Private by default. Familiar at every step.</h2><p>Encryption is part of the workflow, not a second product to learn.</p></div>
          <div className="steps-grid">
            {([
              ['01', 'Create a payroll run', 'Add recipient wallets and amounts in a familiar payroll form.', WalletCards],
              ['02', 'Encrypt in the browser', 'Amounts become encrypted before they leave the administrator’s device.', LockKeyhole],
              ['03', 'Fund and settle', 'The contract records a verifiable payment without publishing the value.', Banknote],
              ['04', 'Recipient reveals', 'Each recipient sees only the payment their wallet is authorized to access.', Eye],
            ] as Array<[string, string, string, LucideIcon]>).map(([number, title, copy, Icon]) => <div className="step-card" key={String(number)}><span className="step-number">{number}</span><IconBox tone={number === '02' || number === '04' ? 'privacy' : 'indigo'}><Icon size={19} /></IconBox><h3>{title}</h3><p>{copy}</p><ArrowRight className="step-arrow" size={17} /></div>)}
          </div>
        </section>

        <section id="features" className="section section-features container-wide">
          <div className="section-heading split-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> Built around the privacy boundary</div><h2>The details that make confidential payroll usable.</h2></div><p>Every feature reinforces the same idea: financial privacy should be the default, while accountability stays available to the people who need it.</p></div>
          <div className="feature-grid">
            <FeatureCard icon={<ShieldCheck size={21} />} title="Encrypted amounts" copy="Payment values remain encrypted in the contract and masked in public views." tone="privacy" large />
            <FeatureCard icon={<KeyRound size={21} />} title="Recipient-specific access" copy="A wallet can reveal its own payment without gaining access to someone else’s." tone="indigo" />
            <FeatureCard icon={<ReceiptText size={21} />} title="Clear payroll lifecycle" copy="Draft, approved, funded, claimable, and completed states keep the workflow legible." tone="success" />
            <FeatureCard icon={<CheckCircle2 size={21} />} title="Duplicate-claim protection" copy="The contract records the claim so the same payment cannot be collected twice." tone="warning" />
          </div>
        </section>

        <section id="architecture" className="section architecture-section container">
          <div className="architecture-copy"><div className="eyebrow"><span className="eyebrow-line" /> Under the hood</div><h2>Public settlement. Private financial state.</h2><p>PayFlow Private connects a familiar web experience to Zama’s FHE-enabled contracts on BNB Smart Chain.</p><a className="text-link" href="/app">Explore the demo <ArrowRight size={16} /></a></div>
          <div className="architecture-diagram">
            <div className="arch-node"><IconBox tone="indigo"><WalletCards size={18} /></IconBox><span>Wallet</span><b>Sign & authorize</b></div><div className="arch-connector"><ArrowRight size={18} /></div>
            <div className="arch-node arch-node-highlight"><IconBox tone="privacy"><Sparkles size={18} /></IconBox><span>Zama SDK</span><b>Encrypt & decrypt</b></div><div className="arch-connector"><ArrowRight size={18} /></div>
            <div className="arch-node"><IconBox tone="success"><Banknote size={18} /></IconBox><span>Payroll contract</span><b>Compute privately</b></div>
            <div className="arch-footer"><span className="public-pill"><span /> BNB Smart Chain testnet</span><span className="private-pill"><ShieldCheck size={13} /> Encrypted payment state</span></div>
          </div>
        </section>

        <section id="documentation" className="section docs-section container-wide">
          <div className="docs-panel"><div className="docs-intro"><div className="eyebrow"><span className="eyebrow-line" /> Documentation</div><h2>Understand the product before you connect a wallet.</h2><p>Product and technical guides for teams evaluating confidential payroll onchain.</p><Button href="/app" variant="secondary" icon={<ArrowUpRight size={16} />}>Open docs preview</Button></div><div className="docs-links"><DocLink icon={<LayoutDashboard size={17} />} title="Overview" copy="Product scope and problem" /><DocLink icon={<Zap size={17} />} title="Getting started" copy="Install and run the demo" /><DocLink icon={<FileText size={17} />} title="Integration" copy="SDK and contract flow" /><DocLink icon={<CircleHelp size={17} />} title="FAQ" copy="Common questions" /></div></div>
        </section>

        <section id="faq" className="section faq-section container">
          <div className="section-heading split-heading"><div><div className="eyebrow"><span className="eyebrow-line" /> Questions, answered</div><h2>Privacy should not feel mysterious.</h2></div><p>Clear answers for administrators, contributors, and curious observers.</p></div>
          <div className="faq-list">{faqs.map(([question, answer], index) => <div className={`faq-item ${faqOpen === index ? 'faq-open' : ''}`} key={question}><button onClick={() => setFaqOpen(faqOpen === index ? null : index)} aria-expanded={faqOpen === index}><span>{question}</span><ChevronDown size={18} /></button>{faqOpen === index && <p>{answer}</p>}</div>)}</div>
        </section>
      </main>

      <footer className="site-footer"><div className="container footer-inner"><div><BrandMark inverted /><p>Private payroll for onchain teams.</p></div><div className="footer-links"><a href="#how-it-works">How it works</a><a href="#features">Features</a><a href="#architecture">Architecture</a><a href="/app">Open app</a></div><div className="footer-meta"><span><span className="live-dot" /> BNB testnet</span><span>Built with Zama</span></div></div></footer>
    </div>
  )
}

function FeatureCard({ icon, title, copy, tone, large = false }: { icon: ReactNode; title: string; copy: string; tone: 'privacy' | 'indigo' | 'success' | 'warning'; large?: boolean }) {
  return <article className={`feature-card feature-${tone} ${large ? 'feature-large' : ''}`}><IconBox tone={tone}>{icon}</IconBox><div><h3>{title}</h3><p>{copy}</p></div><ArrowUpRight className="feature-arrow" size={16} /></article>
}

function DocLink({ icon, title, copy }: { icon: ReactNode; title: string; copy: string }) {
  return <a className="doc-link" href="/app"><IconBox tone="neutral">{icon}</IconBox><span><b>{title}</b><small>{copy}</small></span><ArrowRight size={15} /></a>
}

function AppShell() {
  const [connected, setConnected] = useState(false)
  const [walletAddress, setWalletAddress] = useState<string | null>(null)
  const [walletMode, setWalletMode] = useState<'wallet' | 'demo' | null>(null)
  const [walletClient, setWalletClient] = useState<WalletClient | null>(null)
  const [publicClient, setPublicClient] = useState<PublicClient | null>(null)
  const [chainOk, setChainOk] = useState(false)
  const [role, setRole] = useState<Role>('admin')
  const [runs, setRuns] = useState(initialRuns)
  const [activities, setActivities] = useState(initialActivities)
  const [payments, setPayments] = useState(initialPayments)
  const [activeRun, setActiveRun] = useState<PayrollRun | null>(null)
  const [mobileNav, setMobileNav] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error'; txHash?: string } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [chainLoading, setChainLoading] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [walletModalOpen, setWalletModalOpen] = useState(false)
  const [walletConnectingId, setWalletConnectingId] = useState<WalletId | null>(null)
  const [walletModalError, setWalletModalError] = useState<string | null>(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)

  const contractAddress = payrollContractAddress()
  const realMode = connected && walletMode === 'wallet' && chainOk && Boolean(contractAddress) && Boolean(walletClient) && Boolean(publicClient)
  const account = walletAddress as Address | undefined

  const showToast = (message: string, tone: 'success' | 'error' = 'success', txHash?: string) => {
    setToast({ message, tone, txHash })
    window.setTimeout(() => setToast(null), txHash ? 6000 : 3200)
  }

  const applyConnection = (connection: WalletConnection) => {
    setPublicClient(connection.publicClient)
    setConnected(true)
    setWalletMode(connection.mode)
    setWalletAddress(connection.address ?? null)
    setWalletClient(connection.walletClient ?? null)
    setChainOk(connection.onCorrectChain)
  }

  const resetWalletState = () => {
    setConnected(false)
    setWalletMode(null)
    setWalletAddress(null)
    setWalletClient(null)
    setChainOk(false)
    setAccountMenuOpen(false)
    setActiveRun(null)
    setRuns(initialRuns)
    setActivities(initialActivities)
    setPayments(initialPayments)
    setRefreshKey(0)
  }

  const connectWallet = async (walletId?: WalletId) => {
    if (!walletId) {
      setWalletModalError(null)
      setWalletModalOpen(true)
      return
    }
    setWalletModalError(null)
    setWalletConnectingId(walletId)
    try {
      let connection = await connectBrowserWallet(walletId)
      if (connection.mode === 'wallet' && !connection.onCorrectChain) {
        try {
          await switchToPayflowChain()
          const chainId = await getWalletChainId()
          connection = { ...connection, chainId, onCorrectChain: isExpectedChain(chainId) }
        } catch {
          showToast('Wallet connected — switch to BNB testnet to transact', 'error')
        }
      }
      applyConnection(connection)
      setWalletModalOpen(false)
      if (connection.mode === 'demo') {
        setRuns(initialRuns)
        setActivities(initialActivities)
        setPayments(initialPayments)
        showToast('No injected wallet found — using demo mode')
      } else if (connection.onCorrectChain) {
        showToast(hasConfiguredPayrollAddress() ? 'Wallet connected on BNB testnet' : 'Wallet connected — set VITE_PAYFLOW_PAYROLL_ADDRESS for live payroll')
      } else {
        showToast('Wallet connected — switch to BNB testnet to transact', 'error')
      }
    } catch (error) {
      const message = errorMessage(error)
      setWalletModalError(message)
      showToast(message, 'error')
    } finally {
      setWalletConnectingId(null)
    }
  }

  const disconnectWallet = async () => {
    await disconnectBrowserWallet()
    resetWalletState()
    showToast('Wallet disconnected')
  }

  useEffect(() => {
    const offChain = onWalletChainChanged((chainId) => {
      const ok = isExpectedChain(chainId)
      setChainOk(ok)
      showToast(ok ? 'Network switched to BNB testnet' : 'Switch to BNB testnet to transact')
    })
    const offAccounts = onWalletAccountsChanged((accounts) => {
      if (!accounts[0]) {
        resetWalletState()
        return
      }
      void reconnectBrowserWallet().then((connection) => {
        if (connection) applyConnection(connection)
      }).catch(() => undefined)
    })
    return () => {
      offChain()
      offAccounts()
    }
  }, [walletMode, walletAddress])

  useEffect(() => {
    if (!realMode || !contractAddress || !publicClient || !account) return
    let cancelled = false
    setChainLoading(true)
    const load = async () => {
      try {
        if (role === 'admin') {
          const [chainRuns, chainActivity] = await Promise.all([
            readOnChainRuns(publicClient, contractAddress),
            readOnChainActivity(publicClient, contractAddress),
          ])
          if (cancelled) return
          setRuns(chainRuns.map(mapOnChainRun))
          setActivities(chainActivity.map(mapOnChainActivity))
        } else {
          const chainPayments = await readOnChainRecipientPayments(publicClient, contractAddress, account)
          if (cancelled) return
          setPayments(chainPayments.map(mapOnChainPayment))
        }
      } catch (error) {
        if (!cancelled) showToast(`Could not load on-chain data: ${errorMessage(error)}`, 'error')
      } finally {
        if (!cancelled) setChainLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [realMode, role, contractAddress, publicClient, account, refreshKey])

  const fundRun = async (id: string) => {
    const run = runs.find((item) => item.id === id)
    if (connected && walletMode === 'wallet') {
      if (!chainOk) {
        showToast('Switch to BNB testnet to fund payroll')
        return
      }
      if (!contractAddress) {
        showToast('Set VITE_PAYFLOW_PAYROLL_ADDRESS to transact')
        return
      }
    }
    if (realMode && run?.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      setBusyAction(`fund-${id}`)
      try {
        const hash = await fundPayrollRunOnChain({
          walletClient,
          publicClient,
          contractAddress,
          runId: run.chainRunId,
          account,
        })
        showToast('Payroll run funded on-chain', 'success', hash)
        setActiveRun((current) => current && current.id === id ? { ...current, status: 'Funded' } : current)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        showToast(`Funding failed: ${errorMessage(error)}`, 'error')
      } finally {
        setBusyAction(null)
      }
      return
    }
    setRuns((current) => current.map((item) => item.id === id ? { ...item, status: 'Funded' } : item))
    setActivities((current) => [{ title: 'Payroll run funded', detail: run?.name ?? 'Payroll run', time: 'Just now', icon: 'funded' }, ...current])
    setActiveRun((current) => current && current.id === id ? { ...current, status: 'Funded' } : current)
    showToast('Payroll run funded in demo mode')
  }

  const claimPayment = async (id: string) => {
    const payment = payments.find((item) => item.id === id)
    if (connected && walletMode === 'wallet') {
      if (!chainOk) {
        showToast('Switch to BNB testnet to claim payments')
        return
      }
      if (!contractAddress) {
        showToast('Set VITE_PAYFLOW_PAYROLL_ADDRESS to transact')
        return
      }
    }
    if (realMode && payment?.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      setBusyAction(`claim-${id}`)
      try {
        const hash = await claimPaymentOnChain({
          walletClient,
          publicClient,
          contractAddress,
          runId: payment.chainRunId,
          account,
        })
        showToast('Payment claimed on-chain', 'success', hash)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        showToast(`Claim failed: ${errorMessage(error)}`, 'error')
      } finally {
        setBusyAction(null)
      }
      return
    }
    setPayments((current) => current.map((item) => item.id === id ? { ...item, status: 'Claimed' } : item))
    showToast('Payment claimed in demo mode')
  }

  const revealPayment = async (payment: Payment): Promise<string> => {
    if (connected && walletMode === 'wallet' && !chainOk) throw new Error('Switch to BNB testnet to reveal on-chain payments')
    if (connected && walletMode === 'wallet' && !contractAddress) throw new Error('Set VITE_PAYFLOW_PAYROLL_ADDRESS to reveal on-chain payments')
    if (realMode && payment.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      const value = await revealPaymentOnChain({
        walletClient,
        publicClient,
        contractAddress,
        runId: payment.chainRunId,
        recipient: account,
        account,
      })
      return formatTokenAmount(value)
    }
    if (!payment.amount) throw new Error('No payment amount available in demo mode')
    return payment.amount
  }

  const revealRecipientAmount = async (run: PayrollRun, recipient: Address): Promise<string> => {
    if (connected && walletMode === 'wallet' && !chainOk) throw new Error('Switch to BNB testnet to reveal on-chain payments')
    if (connected && walletMode === 'wallet' && !contractAddress) throw new Error('Set VITE_PAYFLOW_PAYROLL_ADDRESS to reveal on-chain payments')
    if (realMode && run.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      const value = await revealPaymentOnChain({
        walletClient,
        publicClient,
        contractAddress,
        runId: run.chainRunId,
        recipient,
        account,
      })
      return formatTokenAmount(value)
    }
    return '7,500.00 cUSDT'
  }

  const syncActiveRun = async (chainRunId: number) => {
    if (!publicClient || !contractAddress) return
    try {
      const run = await readOnChainRun(publicClient, contractAddress, chainRunId)
      setActiveRun(mapOnChainRun(run))
    } catch {}
  }

  const ensureLiveReady = (action: string): boolean => {
    if (connected && walletMode === 'wallet') {
      if (!chainOk) {
        showToast(`Switch to BNB testnet to ${action}`)
        return false
      }
      if (!contractAddress) {
        showToast('Set VITE_PAYFLOW_PAYROLL_ADDRESS to transact')
        return false
      }
    }
    return true
  }

  const createRun = async () => {
    if (!ensureLiveReady('create a payroll run')) return
    if (realMode && walletClient && publicClient && contractAddress && account) {
      setBusyAction('create-run')
      try {
        const hash = await createPayrollRunOnChain({ walletClient, publicClient, contractAddress, account })
        showToast('Payroll run created on-chain', 'success', hash)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        showToast(`Create run failed: ${errorMessage(error)}`, 'error')
      } finally {
        setBusyAction(null)
      }
      return
    }
    const today = new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    setRuns((current) => {
      const highest = current.reduce((max, run) => {
        const value = Number.parseInt(run.id.replace(/\D/g, ''), 10)
        return Number.isNaN(value) ? max : Math.max(max, value)
      }, 2047)
      const nextRun: PayrollRun = {
        id: `RUN-${highest + 1}`,
        name: 'New payroll run',
        status: 'Draft',
        recipients: 0,
        claimed: 0,
        created: today,
        date: today,
      }
      return [nextRun, ...current]
    })
    setActivities((current) => [{ title: 'Payroll run created', detail: 'New payroll run', time: 'Just now', icon: 'approved' }, ...current])
    showToast('Payroll run created in demo mode')
  }

  const addPayment = async (runId: string, recipient: Address, amount: bigint): Promise<boolean> => {
    if (!ensureLiveReady('add a payment')) return false
    const run = runs.find((item) => item.id === runId)
    if (realMode && run?.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      setBusyAction(`add-payment-${runId}`)
      try {
        const hash = await addPaymentOnChain({
          walletClient,
          publicClient,
          contractAddress,
          runId: run.chainRunId,
          recipient,
          amount,
          account,
        })
        showToast('Encrypted payment added on-chain', 'success', hash)
        await syncActiveRun(run.chainRunId)
        setRefreshKey((key) => key + 1)
        return true
      } catch (error) {
        showToast(`Add payment failed: ${errorMessage(error)}`, 'error')
        return false
      } finally {
        setBusyAction(null)
      }
    }
    setRuns((current) => current.map((item) => item.id === runId ? { ...item, recipients: item.recipients + 1 } : item))
    setActiveRun((current) => current && current.id === runId ? { ...current, recipients: current.recipients + 1 } : current)
    setActivities((current) => [{ title: 'Payment added', detail: `${run?.name ?? 'Payroll run'} · encrypted amount`, time: 'Just now', icon: 'approved' }, ...current])
    showToast('Encrypted payment added in demo mode')
    return true
  }

  const approveRun = async (runId: string) => {
    if (!ensureLiveReady('approve a payroll run')) return
    const run = runs.find((item) => item.id === runId)
    if (realMode && run?.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      setBusyAction(`approve-${runId}`)
      try {
        const hash = await approvePayrollRunOnChain({
          walletClient,
          publicClient,
          contractAddress,
          runId: run.chainRunId,
          account,
        })
        showToast('Payroll run approved on-chain', 'success', hash)
        await syncActiveRun(run.chainRunId)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        showToast(`Approval failed: ${errorMessage(error)}`, 'error')
      } finally {
        setBusyAction(null)
      }
      return
    }
    setRuns((current) => current.map((item) => item.id === runId ? { ...item, status: 'Approved' } : item))
    setActiveRun((current) => current && current.id === runId ? { ...current, status: 'Approved' } : current)
    setActivities((current) => [{ title: 'Payroll run approved', detail: run?.name ?? 'Payroll run', time: 'Just now', icon: 'approved' }, ...current])
    showToast('Payroll run approved in demo mode')
  }

  const cancelRun = async (runId: string) => {
    if (!ensureLiveReady('cancel a payroll run')) return
    const run = runs.find((item) => item.id === runId)
    if (realMode && run?.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      setBusyAction(`cancel-${runId}`)
      try {
        const hash = await cancelPayrollRunOnChain({
          walletClient,
          publicClient,
          contractAddress,
          runId: run.chainRunId,
          account,
        })
        showToast('Payroll run cancelled on-chain', 'success', hash)
        await syncActiveRun(run.chainRunId)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        showToast(`Cancellation failed: ${errorMessage(error)}`, 'error')
      } finally {
        setBusyAction(null)
      }
      return
    }
    setRuns((current) => current.map((item) => item.id === runId ? { ...item, status: 'Cancelled' } : item))
    setActiveRun((current) => current && current.id === runId ? { ...current, status: 'Cancelled' } : current)
    setActivities((current) => [{ title: 'Payroll run cancelled', detail: run?.name ?? 'Payroll run', time: 'Just now', icon: 'approved' }, ...current])
    showToast('Payroll run cancelled in demo mode')
  }

  return <div className="app-shell">
    <aside className={`app-sidebar ${mobileNav ? 'app-sidebar-open' : ''}`}>
      <div className="sidebar-top"><BrandMark /><button className="sidebar-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><PanelLeftClose size={18} /></button></div>
      <div className="sidebar-context"><span className="context-label">Workspace</span><button className="workspace-switcher"><span className="workspace-avatar">N</span><span><b>Northstar Labs</b><small>Private payroll</small></span><ChevronDown size={15} /></button></div>
      <nav className="app-nav"><span className="nav-label">Manage</span><a className="app-nav-item nav-active" href="#overview" onClick={() => setMobileNav(false)}><LayoutDashboard size={17} /> Overview</a><a className="app-nav-item" href="#runs" onClick={() => setMobileNav(false)}><ReceiptText size={17} /> Payroll runs <span className="nav-count">4</span></a><a className="app-nav-item" href="#recipient" onClick={() => { setRole('recipient'); setMobileNav(false) }}><UsersRound size={17} /> Recipients</a><span className="nav-label nav-label-spaced">Resources</span><a className="app-nav-item" href="#docs" onClick={() => setMobileNav(false)}><BookOpen size={17} /> Documentation</a><a className="app-nav-item" href="#support" onClick={() => setMobileNav(false)}><LifeBuoy size={17} /> Support</a></nav>
      <div className="sidebar-bottom"><div className="network-card"><span className="live-dot" /><span><b>BNB testnet</b><small>Connected environment</small></span></div><div className="sidebar-wallet"><span className="wallet-avatar">{connected ? 'U' : '?'}</span><span><b>{connected ? (walletMode === 'demo' ? 'Demo wallet' : 'Connected wallet') : 'Guest mode'}</b><small className="mono">{connected ? (walletAddress ? shortAddress(walletAddress) : '0x71...A91C') : 'Not connected'}</small></span><MoreHorizontal size={17} /></div></div>
    </aside>
    {mobileNav && <button className="sidebar-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}

    <div className="app-main">
      <header className="app-topbar"><div className="app-topbar-left"><button className="mobile-nav-trigger" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={21} /></button><span className="mobile-brand"><BrandMark /></span><div className="breadcrumbs"><span>Northstar Labs</span><ArrowRight size={13} /><b>{role === 'admin' ? 'Overview' : 'My payments'}</b></div></div><div className="app-topbar-actions"><button className="testnet-pill" onClick={() => { if (connected && walletMode === 'wallet' && !chainOk) { switchToPayflowChain().then(() => { setChainOk(true); showToast('Network switched to BNB testnet') }).catch(() => showToast('Could not switch network')) } }}><span className="live-dot" /> {connected && walletMode === 'wallet' && !chainOk ? 'Switch to BNB testnet' : 'BNB testnet'}</button><button className="role-toggle" onClick={() => setRole(role === 'admin' ? 'recipient' : 'admin')}><span className="role-toggle-dot" /> View as {role === 'admin' ? 'recipient' : 'admin'} <ChevronDown size={14} /></button>{connected ? <div className="wallet-menu-wrap"><button className="connected-wallet" onClick={() => setAccountMenuOpen((open) => !open)}><span className="wallet-avatar">U</span><span className="mono">{walletAddress ? shortAddress(walletAddress) : '0x71...A91C'}</span><ChevronDown size={14} /></button>{accountMenuOpen && <><button className="wallet-menu-backdrop" onClick={() => setAccountMenuOpen(false)} aria-label="Close wallet menu" /><div className="wallet-menu"><div className="wallet-menu-head"><span className="wallet-avatar">U</span><span><b>{walletMode === 'demo' ? 'Demo wallet' : 'Connected wallet'}</b><small className="mono">{walletAddress ? shortAddress(walletAddress) : 'Demo mode'}</small></span></div><div className="wallet-menu-status"><span className="live-dot" />{walletMode === 'demo' ? 'Demo mode' : chainOk ? 'BNB testnet' : 'Wrong network'}</div><button className="wallet-menu-disconnect" onClick={() => { void disconnectWallet() }}><LogOut size={15} /> Disconnect</button></div></>}</div> : <Button size="sm" variant="secondary" onClick={() => { void connectWallet() }} icon={<WalletCards size={15} />}>Connect wallet</Button>}</div></header>
      <main className="app-content">{role === 'admin' ? <AdminDashboard runs={runs} activities={activities} connected={connected} loading={chainLoading} realMode={realMode} busyAction={busyAction} onConnect={() => { void connectWallet() }} onSelectRun={setActiveRun} onFundRun={fundRun} onNewRun={createRun} /> : <RecipientDashboard payments={payments} connected={connected} loading={chainLoading} realMode={realMode} walletAddress={walletAddress} busyAction={busyAction} onConnect={() => { void connectWallet() }} onClaim={claimPayment} onReveal={revealPayment} />}</main>
      <nav className="mobile-bottom-nav"><a className={role === 'admin' ? 'bottom-active' : ''} href="#overview" onClick={() => setRole('admin')}><LayoutDashboard size={18} /><span>Overview</span></a><a href="#runs" onClick={() => setRole('admin')}><ReceiptText size={18} /><span>Runs</span></a><a className={role === 'recipient' ? 'bottom-active' : ''} href="#recipient" onClick={() => setRole('recipient')}><UsersRound size={18} /><span>Payments</span></a><a href="#docs"><BookOpen size={18} /><span>More</span></a></nav>
    </div>
    {activeRun && <RunDetail run={activeRun} connected={connected} realMode={realMode} busyAction={busyAction} funding={busyAction === `fund-${activeRun.id}`} onClose={() => setActiveRun(null)} onFund={() => { void fundRun(activeRun.id) }} onRevealRecipient={(recipient) => revealRecipientAmount(activeRun, recipient)} onAddPayment={(recipient, amount) => addPayment(activeRun.id, recipient, amount)} onApprove={() => { void approveRun(activeRun.id) }} onCancel={() => { void cancelRun(activeRun.id) }} />}
    {toast && <div className={`toast toast-${toast.tone}`}>{toast.tone === 'error' ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}<span>{toast.message}</span>{toast.txHash && <a href={explorerTransactionUrl(toast.txHash)} target="_blank" rel="noreferrer">View tx <ArrowUpRight size={13} /></a>}</div>}
    {walletModalOpen && <WalletConnectModal connectingId={walletConnectingId} error={walletModalError} onClose={() => { if (!walletConnectingId) { setWalletModalOpen(false); setWalletModalError(null) } }} onSelect={(walletId) => { void connectWallet(walletId) }} />}
  </div>
}

function AdminDashboard({ runs, activities, connected, loading, realMode, busyAction, onConnect, onSelectRun, onFundRun, onNewRun }: { runs: PayrollRun[]; activities: ActivityItem[]; connected: boolean; loading: boolean; realMode: boolean; busyAction: string | null; onConnect: () => void; onSelectRun: (run: PayrollRun) => void; onFundRun: (id: string) => void; onNewRun: () => void | Promise<void> }) {
  const active = runs.filter((run) => run.status === 'Funded' || run.status === 'Approved').length
  const pending = runs.reduce((total, run) => total + (run.recipients - run.claimed), 0)
  return <>
    <section className="page-intro"><div><span className="eyebrow"><span className="eyebrow-line" /> Administrator workspace</span><h1>Good afternoon, Umar</h1><p>Manage private payroll runs for Northstar Labs.</p></div><div className="page-actions"><Button variant="secondary" size="sm" icon={<ArrowUpRight size={15} />}>View docs</Button><Button size="sm" disabled={busyAction === 'create-run'} icon={busyAction === 'create-run' ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />} onClick={connected ? () => { void onNewRun() } : onConnect}>{connected ? (busyAction === 'create-run' ? 'Creating…' : 'New payroll run') : 'Connect wallet'}</Button></div></section>
    {!connected && <div className="connect-banner"><div className="connect-banner-icon"><WalletCards size={22} /></div><div><b>Connect your wallet to manage payroll</b><p>{realMode ? 'Connected to the configured PrivatePayroll contract on BNB testnet.' : 'Demo mode keeps the workflow local until a wallet and contract are connected.'}</p></div><Button size="sm" onClick={onConnect} icon={<ArrowRight size={15} />}>Connect wallet</Button></div>}
    <div className="metric-grid"><MetricCard icon={<ReceiptText size={18} />} label="Active payroll runs" value={String(active)} detail="2 ready for action" tone="indigo" /><MetricCard icon={<UsersRound size={18} />} label="Total recipients" value="32" detail="Across 4 runs" tone="privacy" /><MetricCard icon={<Clock3 size={18} />} label="Pending claims" value={String(pending)} detail="Awaiting recipient action" tone="warning" /><MetricCard icon={<BarChart3 size={18} />} label="Private settlements" value="100%" detail="Amounts protected by default" tone="success" /></div>
    <section id="runs" className="dashboard-grid"><div className="panel runs-panel"><div className="panel-header"><div><h2>Payroll runs</h2><p>Public status, private amounts.</p></div><button className="panel-menu" aria-label="More payroll run options"><MoreHorizontal size={18} /></button></div><div className="run-table"><div className="run-table-head"><span>Run</span><span>Status</span><span>Recipients</span><span>Created</span><span /></div>{loading && <div className="empty-state">Loading on-chain payroll runs…</div>}{!loading && runs.length === 0 && <div className="empty-state">No payroll runs found on-chain yet.</div>}{runs.map((run) => <button className="run-row" key={run.id} onClick={() => onSelectRun(run)}><span className="run-name"><span className="run-icon"><ReceiptText size={16} /></span><span><b>{run.name}</b><small className="mono">{run.id}</small></span></span><StatusBadge status={run.status} /><span className="recipient-count"><b>{run.claimed}/{run.recipients}</b><small>claimed</small></span><span className="run-date">{run.created}</span><ArrowRight className="row-arrow" size={16} /></button>)}</div><div className="panel-footer"><a href="#runs">View all payroll runs <ArrowRight size={14} /></a><span><ShieldCheck size={14} /> Amounts stay encrypted</span></div></div><ActivityPanel activities={activities} /></section>
  </>
}

function MetricCard({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: string; detail: string; tone: 'indigo' | 'privacy' | 'warning' | 'success' }) {
  return <article className="metric-card"><IconBox tone={tone}>{icon}</IconBox><span className="metric-label">{label}</span><strong>{value}</strong><small>{detail}</small></article>
}

function ActivityPanel({ activities }: { activities: ActivityItem[] }) {
  return <aside className="panel activity-panel"><div className="panel-header"><div><h2>Recent activity</h2><p>Public events only.</p></div><Activity size={18} className="muted" /></div><div className="activity-list">{activities.length === 0 && <div className="empty-state">No public activity yet.</div>}{activities.map((item, index) => <div className={`activity-item ${item.txHash ? 'activity-link' : ''}`} onClick={() => { if (item.txHash) window.open(explorerTransactionUrl(item.txHash), '_blank', 'noreferrer') }} key={`${item.title}-${index}`}><IconBox tone={item.icon === 'claimed' ? 'success' : item.icon === 'funded' ? 'privacy' : 'indigo'}>{item.icon === 'claimed' ? <CheckCircle2 size={16} /> : item.icon === 'funded' ? <Banknote size={16} /> : <ReceiptText size={16} />}</IconBox><span><b>{item.title}</b><small>{item.detail}</small><em>{item.time}</em></span></div>)}</div><div className="activity-footer"><span className="public-dot" /> Only public metadata is shown here.</div></aside>
}

function RecipientDashboard({ payments, connected, loading, realMode, walletAddress, busyAction, onConnect, onClaim, onReveal }: { payments: Payment[]; connected: boolean; loading: boolean; realMode: boolean; walletAddress: string | null; busyAction: string | null; onConnect: () => void; onClaim: (id: string) => void | Promise<void>; onReveal: (payment: Payment) => Promise<string> }) {
  const [revealed, setRevealed] = useState<Record<string, string>>({})
  const [revealingId, setRevealingId] = useState<string | null>(null)
  const [revealErrors, setRevealErrors] = useState<Record<string, string>>({})
  const toggleReveal = async (payment: Payment) => {
    if (revealed[payment.id]) {
      setRevealed((current) => {
        const next = { ...current }
        delete next[payment.id]
        return next
      })
      return
    }
    setRevealingId(payment.id)
    setRevealErrors((current) => {
      const next = { ...current }
      delete next[payment.id]
      return next
    })
    try {
      const value = await onReveal(payment)
      setRevealed((current) => ({ ...current, [payment.id]: value }))
    } catch (error) {
      setRevealErrors((current) => ({ ...current, [payment.id]: errorMessage(error) }))
    } finally {
      setRevealingId(null)
    }
  }
  return <>
    <section id="recipient" className="page-intro"><div><span className="eyebrow"><span className="eyebrow-line" /> Recipient view</span><h1>My private payments</h1><p>Only payments authorized for this wallet appear here.</p></div><div className="page-actions"><Button variant="secondary" size="sm" icon={<ShieldCheck size={15} />}>How privacy works</Button></div></section>
    {!connected && <div className="connect-banner"><div className="connect-banner-icon"><WalletCards size={22} /></div><div><b>Connect the recipient wallet to continue</b><p>Use demo mode to preview a wallet-scoped payment experience.</p></div><Button size="sm" onClick={onConnect} icon={<ArrowRight size={15} />}>Connect wallet</Button></div>}
    <div className="recipient-layout"><section className="recipient-main"><div className="recipient-summary"><div><span className="metric-label">Available to claim</span><div className="masked-total"><span>••••••</span><PrivacyBadge>Authorized value</PrivacyBadge></div><small>Amounts are revealed only to the connected wallet.</small></div><IconBox tone="privacy"><LockKeyhole size={22} /></IconBox></div><div className="payment-list-header"><div><h2>Payment history</h2><p>Private amounts, public status.</p></div><button className="filter-button">All payments <ChevronDown size={14} /></button></div><div className="payment-list">{loading && <div className="empty-state">Loading authorized payments from BNB testnet…</div>}{!loading && payments.length === 0 && <div className="empty-state">{realMode ? 'No on-chain payments are authorized for this wallet.' : 'No payments yet.'}</div>}{payments.map((payment) => { const isRevealed = Boolean(revealed[payment.id]); return <article className="payment-card" key={payment.id}><div className="payment-card-top"><div className="payment-title"><span className="run-icon"><ReceiptText size={16} /></span><span><b>{payment.run}</b><small>{payment.date} · <span className="mono">{payment.id}</span></small></span></div><StatusBadge status={payment.status} /></div><div className="payment-card-body"><div><span className="metric-label">Payment amount</span><div className={`private-amount ${isRevealed ? 'amount-revealed' : ''}`}>{isRevealed ? revealed[payment.id] : revealingId === payment.id ? 'Revealing…' : 'Encrypted amount'}<PrivacyBadge>{isRevealed ? 'Visible to you' : revealingId === payment.id ? 'Decrypting' : 'Encrypted'}</PrivacyBadge></div></div><div className="payment-actions">{payment.status === 'Claimable' && <Button size="sm" disabled={busyAction === `claim-${payment.id}`} onClick={() => { void onClaim(payment.id) }} icon={busyAction === `claim-${payment.id}` ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}>{busyAction === `claim-${payment.id}` ? 'Claiming…' : 'Claim payment'}</Button>}<button className="reveal-button" disabled={revealingId === payment.id} onClick={() => { void toggleReveal(payment) }}>{revealingId === payment.id ? <LoaderCircle className="spin" size={15} /> : isRevealed ? <EyeOff size={15} /> : <Eye size={15} />}{revealingId === payment.id ? 'Revealing…' : isRevealed ? 'Hide amount' : 'Reveal authorized amount'}</button></div></div>{revealErrors[payment.id] && <div className="form-error">{revealErrors[payment.id]}</div>}<div className="payment-card-footer"><span><ShieldCheck size={14} /> Authorized for <span className="mono">{walletAddress ? shortAddress(walletAddress) : '0x71...A91C'}</span></span><a href="#transaction">View transaction <ArrowUpRight size={13} /></a></div></article> })}</div></section><aside className="recipient-aside"><div className="panel privacy-panel"><IconBox tone="privacy"><ShieldCheck size={19} /></IconBox><h3>Your privacy boundary</h3><p>PayFlow Private keeps payment amounts hidden from public views. This wallet can reveal only its own authorized values.</p><div className="privacy-check"><Check size={15} /><span>Amount encrypted onchain</span></div><div className="privacy-check"><Check size={15} /><span>Recipient access scoped to wallet</span></div><div className="privacy-check"><Check size={15} /><span>Claim status remains verifiable</span></div><a className="text-link" href="#faq">Read the FAQ <ArrowRight size={14} /></a></div><div className="panel help-panel"><CircleHelp size={18} /><div><b>Need help?</b><p>Read how authorized decryption works.</p></div><ArrowUpRight size={15} /></div></aside></div>
  </>
}

function RunDetail({ run, connected, realMode, busyAction, funding, onClose, onFund, onRevealRecipient, onAddPayment, onApprove, onCancel }: { run: PayrollRun; connected: boolean; realMode: boolean; busyAction: string | null; funding: boolean; onClose: () => void; onFund: () => void; onRevealRecipient: (recipient: Address) => Promise<string>; onAddPayment: (recipient: Address, amount: bigint) => Promise<boolean>; onApprove: () => void; onCancel: () => void }) {
  const [revealedAmount, setRevealedAmount] = useState<string | null>(null)
  const [revealing, setRevealing] = useState(false)
  const [revealError, setRevealError] = useState<string | null>(null)
  const [recipientInput, setRecipientInput] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const adding = busyAction === `add-payment-${run.id}`
  const approving = busyAction === `approve-${run.id}`
  const cancelling = busyAction === `cancel-${run.id}`
  const firstRecipient = run.recipientAddresses?.[0]
  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPaymentError(null)
    const recipient = recipientInput.trim()
    if (!isAddress(recipient)) {
      setPaymentError('Enter a valid recipient wallet address')
      return
    }
    let amount: bigint
    try {
      amount = parseUnits(amountInput.trim(), 6)
    } catch {
      setPaymentError('Enter a valid cUSDT amount')
      return
    }
    if (amount <= 0n) {
      setPaymentError('Amount must be greater than zero')
      return
    }
    const added = await onAddPayment(recipient as Address, amount)
    if (added) {
      setRecipientInput('')
      setAmountInput('')
    }
  }
  const revealAmount = async () => {
    if (revealedAmount) {
      setRevealedAmount(null)
      return
    }
    setRevealing(true)
    setRevealError(null)
    try {
      setRevealedAmount(firstRecipient ? await onRevealRecipient(firstRecipient) : '7,500.00 cUSDT')
    } catch (error) {
      setRevealError(errorMessage(error))
    } finally {
      setRevealing(false)
    }
  }
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="run-modal" role="dialog" aria-modal="true" aria-labelledby="run-modal-title"><div className="modal-header"><div><span className="eyebrow"><span className="eyebrow-line" /> Payroll run</span><h2 id="run-modal-title">{run.name}</h2><span className="mono muted">{run.id}</span></div><button className="modal-close" onClick={onClose} aria-label="Close run details"><X size={19} /></button></div><div className="modal-status-row"><StatusBadge status={run.status} /><span className="modal-public-note"><ShieldCheck size={14} /> Public status · private amounts</span></div><div className="modal-body"><div className="run-detail-stats"><div><span>Recipients</span><b>{run.recipients}</b></div><div><span>Claimed</span><b>{run.claimed}/{run.recipients}</b></div><div><span>Created</span><b>{run.created}</b></div></div><div className="modal-private-card"><div><PrivacyBadge /><h3>Recipient amounts</h3><p>Per-recipient values are hidden until an authorized reveal is requested.</p></div>{run.recipientAddresses && run.recipientAddresses.length > 0 ? run.recipientAddresses.map((address, index) => <div className="modal-recipient-row" key={address}><span className="run-icon"><UsersRound size={16} /></span><span><b>Recipient</b><small className="mono">{shortAddress(address)}</small></span>{index === 0 ? <button className="modal-reveal" disabled={revealing} onClick={() => { void revealAmount() }}>{revealedAmount ?? (revealing ? 'Decrypting…' : 'Encrypted amount')} {revealing ? <LoaderCircle className="spin" size={14} /> : revealedAmount ? <EyeOff size={14} /> : <Eye size={14} />}</button> : <span className="encrypted-cell"><LockKeyhole size={14} /> Encrypted amount</span>}</div>) : run.recipientAddresses ? <div className="empty-state">No recipients added yet.</div> : <><div className="modal-recipient-row"><span className="run-icon"><UsersRound size={16} /></span><span><b>Recipient A</b><small className="mono">0xA1...11CE</small></span><button className="modal-reveal" disabled={revealing} onClick={() => { void revealAmount() }}>{revealedAmount ?? (revealing ? 'Decrypting…' : 'Encrypted amount')} {revealing ? <LoaderCircle className="spin" size={14} /> : revealedAmount ? <EyeOff size={14} /> : <Eye size={14} />}</button></div><div className="modal-recipient-row"><span className="run-icon"><UsersRound size={16} /></span><span><b>Recipient B</b><small className="mono">0xB0...00B</small></span><span className="encrypted-cell"><LockKeyhole size={14} /> Encrypted amount</span></div></>}{revealError && <div className="form-error">{revealError}</div>}{run.status === 'Draft' && <form className="modal-payment-form" onSubmit={(event) => { void submitPayment(event) }}><div className="form-field"><label htmlFor="payment-recipient">Recipient address</label><input id="payment-recipient" value={recipientInput} onChange={(event) => setRecipientInput(event.target.value)} placeholder="0x..." disabled={adding} autoComplete="off" spellCheck={false} /></div><div className="form-field"><label htmlFor="payment-amount">Amount (cUSDT)</label><input id="payment-amount" value={amountInput} onChange={(event) => setAmountInput(event.target.value)} placeholder="2400.00" inputMode="decimal" disabled={adding} autoComplete="off" /></div>{paymentError && <div className="form-error">{paymentError}</div>}<Button type="submit" size="sm" disabled={adding} icon={adding ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}>{adding ? 'Encrypting & adding…' : 'Add encrypted payment'}</Button></form>}</div><div className="modal-timeline"><div className="timeline-item timeline-done"><span><Check size={14} /></span><div><b>Payroll run created</b><small>{run.created} · transaction confirmed</small></div></div><div className={`timeline-item ${run.status !== 'Draft' ? 'timeline-done' : ''}`}><span>{run.status !== 'Draft' ? <Check size={14} /> : <Clock3 size={14} />}</span><div><b>Payroll run approved</b><small>{run.status !== 'Draft' ? 'Recipients and amounts locked' : 'Awaiting administrator approval'}</small></div></div><div className={`timeline-item ${run.status === 'Funded' || run.status === 'Completed' ? 'timeline-done' : ''}`}><span>{run.status === 'Funded' || run.status === 'Completed' ? <Check size={14} /> : <Banknote size={14} />}</span><div><b>Funded and claimable</b><small>{run.status === 'Funded' || run.status === 'Completed' ? 'Recipients can claim authorized payments' : 'Fund to make payments claimable'}</small></div></div></div></div><div className="modal-footer"><span className="modal-footer-note"><ShieldCheck size={14} /> {realMode ? 'On-chain transaction · BNB testnet' : 'Demo state · no contract call yet'}</span><div className="modal-footer-actions">{run.status === 'Draft' && <Button size="sm" variant="secondary" disabled={run.recipients === 0 || approving || adding || cancelling} onClick={onApprove} icon={approving ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}>{approving ? 'Approving…' : 'Approve run'}</Button>}{(run.status === 'Draft' || run.status === 'Approved') && <Button size="sm" variant="ghost" disabled={cancelling || adding || approving || funding} onClick={onCancel} icon={cancelling ? <LoaderCircle className="spin" size={15} /> : <X size={15} />}>{cancelling ? 'Cancelling…' : 'Cancel run'}</Button>}{run.status === 'Approved' && <Button size="sm" disabled={!connected || funding || cancelling} onClick={onFund} icon={funding ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}>{!connected ? 'Connect wallet' : funding ? 'Funding…' : 'Fund payroll run'}</Button>}{run.status !== 'Approved' && <Button variant="secondary" size="sm" href={realMode && payrollContractAddress() ? explorerAddressUrl(payrollContractAddress()!) : undefined} icon={<ArrowUpRight size={15} />}>View on explorer</Button>}</div></div></section></div>
}

function App() {
  const path = window.location.pathname
  if (path.startsWith('/app')) return <AppShell />
  if (path.startsWith('/docs')) return <DocsPage />
  return <LandingPage />
}

export default App
