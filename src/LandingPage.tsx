import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CircleHelp,
  Eye,
  FileText,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  UsersRound,
  WalletCards,
  X,
  Zap,
} from 'lucide-react'

const heroBars = [18, 26, 22, 34, 30, 44, 38, 56, 48, 64, 54, 72, 60, 84, 68, 92, 76, 88, 70, 96, 78, 86, 66, 90, 72, 82, 62, 74, 56, 68, 50, 60, 44, 54, 38, 46]

const faqs = [
  ['What exactly is encrypted?', 'Payment amounts and balances are encrypted. Run IDs, statuses, timestamps, and transaction metadata remain public so the workflow can be verified.'],
  ['Who can see my payment?', 'Only the wallet authorized for that payment can reveal it. The contract grants access per recipient, and the reveal flow asks that wallet to sign a decryption permit.'],
  ['Can PayFlow Private make wallet addresses anonymous?', 'No. Wallet addresses, timing, and transaction activity remain public blockchain metadata. PayFlow Private protects financial amounts, not full transaction anonymity.'],
  ['Is this production payroll software?', 'This release is a BNB Smart Chain testnet build for the Zama Developer Program. It does not provide tax, HR, identity, or fiat payroll services.'],
  ['What happens when a payment is claimed?', 'The payroll contract marks the claim and transfers the recipient’s encrypted payment from the contract. A second claim for the same payment is rejected onchain.'],
]

function BrandMark() {
  return (
    <a className="lp-brand" href="/" aria-label="PayFlow Private home">
      <span className="lp-brand-mark" aria-hidden="true"><span /></span>
      <span className="lp-brand-name">PayFlow <em>Private</em></span>
    </a>
  )
}

function Eyebrow({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return <div className={`lp-eyebrow ${dark ? 'lp-eyebrow-light' : ''}`}><span className="lp-eyebrow-line" />{children}</div>
}

function FeatureCard({ icon, index, title, copy, metric }: { icon: ReactNode; index: string; title: string; copy: string; metric: string }) {
  return (
    <article className="lp-feature-card lp-reveal">
      <div className="lp-feature-card-top">
        <span className="lp-feature-icon">{icon}</span>
        <span className="lp-feature-index">{index}</span>
      </div>
      <h3>{title}</h3>
      <p>{copy}</p>
      <span className="lp-feature-metric">{metric}</span>
    </article>
  )
}

function StepCard({ number, icon, title, copy }: { number: string; icon: ReactNode; title: string; copy: string }) {
  return (
    <article className="lp-step-card lp-reveal">
      <div className="lp-step-top">
        <span className="lp-step-number">{number}</span>
        <span className="lp-step-icon">{icon}</span>
      </div>
      <h3>{title}</h3>
      <p>{copy}</p>
    </article>
  )
}

function DocCard({ icon, title, copy, href = '/app' }: { icon: ReactNode; title: string; copy: string; href?: string }) {
  return (
    <a className="lp-doc-card lp-reveal" href={href}>
      <span className="lp-doc-icon">{icon}</span>
      <span className="lp-doc-copy">
        <b>{title}</b>
        <small>{copy}</small>
      </span>
      <ArrowUpRight size={16} />
    </a>
  )
}

function Counter({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [count, setCount] = useState(0)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (!('IntersectionObserver' in window)) {
      setCount(value)
      return
    }
    let frame = 0
    let started = false
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0]?.isIntersecting || started) return
      started = true
      observer.disconnect()
      const start = performance.now()
      const duration = 1100
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / duration)
        setCount(Math.round(value * (1 - Math.pow(1 - progress, 3))))
        if (progress < 1) frame = window.requestAnimationFrame(tick)
      }
      frame = window.requestAnimationFrame(tick)
    }, { threshold: 0.4 })
    observer.observe(element)
    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(frame)
    }
  }, [value])

  return <span ref={ref}>{count}{suffix}</span>
}

function LandingPage() {
  const [mobileMenu, setMobileMenu] = useState(false)
  const [faqOpen, setFaqOpen] = useState<number | null>(0)
  const [scrollProgress, setScrollProgress] = useState(0)

  useEffect(() => {
    const updateProgress = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      setScrollProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0)
    }
    updateProgress()
    window.addEventListener('scroll', updateProgress, { passive: true })
    window.addEventListener('resize', updateProgress)
    return () => {
      window.removeEventListener('scroll', updateProgress)
      window.removeEventListener('resize', updateProgress)
    }
  }, [])

  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('.lp-reveal'))
    if (!('IntersectionObserver' in window)) {
      elements.forEach((element) => element.classList.add('lp-visible'))
      return
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('lp-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -7% 0px' })
    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="lp-page">
      <div className="lp-scroll-progress" style={{ transform: `scaleX(${scrollProgress})` }} />
      <header className="lp-header">
        <div className="lp-header-inner">
          <BrandMark />
          <nav className={`lp-nav ${mobileMenu ? 'lp-nav-open' : ''}`}>
            <a href="/docs" onClick={() => setMobileMenu(false)}>Overview</a>
            <a href="#how-it-works" onClick={() => setMobileMenu(false)}>How it works</a>
            <a href="#features" onClick={() => setMobileMenu(false)}>Features</a>
            <a href="#architecture" onClick={() => setMobileMenu(false)}>Architecture</a>
            <a href="/docs" onClick={() => setMobileMenu(false)}>Docs</a>
            <a href="#getting-started" onClick={() => setMobileMenu(false)}>Getting started</a>
            <a className="lp-nav-cta" href="/app" onClick={() => setMobileMenu(false)}>Launch app <ArrowRight size={14} /></a>
          </nav>
          <div className="lp-header-actions">
            <a className="lp-header-link" href="/app">Open app <ArrowUpRight size={14} /></a>
            <a className="lp-btn lp-btn-accent lp-btn-small" href="/app">Launch app <ArrowRight size={14} /></a>
            <button className="lp-menu-button" aria-label="Toggle menu" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </div>
      </header>

      <main>
        <section id="overview" className="lp-hero">
          <div className="lp-hero-glow" />
          <div className="lp-hero-grid" />
          <div className="lp-particles" aria-hidden="true">
            {Array.from({ length: 14 }).map((_, index) => (
              <span key={index} style={{ left: `${(index * 37) % 100}%`, top: `${(index * 53) % 100}%`, animationDelay: `${index * 0.55}s`, animationDuration: `${6 + (index % 5)}s` }} />
            ))}
          </div>
          <div className="lp-hero-inner">
            <div className="lp-hero-eyebrow"><span className="lp-live-dot" /> Confidential payroll on BNB Smart Chain</div>
            <h1>Pay people onchain without publishing their <em>salaries.</em></h1>
            <p className="lp-hero-lede">PayFlow Private keeps compensation encrypted while your payment workflow stays verifiable on BNB Smart Chain.</p>
            <div className="lp-hero-actions">
              <a className="lp-btn lp-btn-accent lp-btn-large" href="/app">Open the demo <ArrowRight size={17} /></a>
              <a className="lp-btn lp-btn-outline lp-btn-large" href="#how-it-works">See how it works <ArrowDownToLine size={16} /></a>
            </div>
            <div className="lp-hero-meta">
              <span><span className="lp-live-dot" /> BNB testnet</span>
              <span>Built with Zama FHE</span>
              <span>Non-custodial workflow</span>
            </div>
          </div>
          <div className="lp-hero-chart" aria-label="Encrypted payroll chart illustration">
            <div className="lp-chart-grid" />
            <div className="lp-chart-bars">
              {heroBars.map((height, index) => <span key={index} style={{ height: `${height}%`, animationDelay: `${index * 35}ms` }} />)}
            </div>
            <div className="lp-chart-overlay">
              <div><span className="lp-chart-kicker">Payroll run #2048</span><b>Funded</b></div>
              <div><span className="lp-chart-kicker">Recipient amounts</span><b className="lp-chart-encrypted"><LockKeyhole size={13} /> Encrypted</b></div>
            </div>
          </div>
        </section>

        <section className="lp-trust">
          <div className="lp-trust-inner">
            <span className="lp-trust-label">Built for onchain teams that need</span>
            <span><ShieldCheck size={16} /> Private compensation</span>
            <span><CheckCircle2 size={16} /> Verifiable settlement</span>
            <span><KeyRound size={16} /> Selective access</span>
            <span><ReceiptText size={16} /> Clear payroll lifecycle</span>
          </div>
        </section>

        <section className="lp-stats">
          <div className="lp-section-inner lp-stats-grid lp-reveal">
            <div><Counter value={100} suffix="%" /><span>encrypted payment values</span></div>
            <div><Counter value={90} suffix=" days" /><span>claim window after funding</span></div>
            <div><Counter value={0} /><span>plaintext amounts in events</span></div>
            <div><Counter value={4} /><span>steps from draft to reveal</span></div>
          </div>
        </section>

        <section className="lp-section lp-problem">
          <div className="lp-problem-card lp-reveal">
            <div className="lp-problem-visual">
              <div className="lp-payroll-mock">
                <div className="lp-payroll-mock-head">
                  <div><span>Payroll run</span><b>#2048 · December contributors</b></div>
                  <span className="lp-pill lp-pill-private"><LockKeyhole size={12} /> Funded</span>
                </div>
                <div className="lp-payroll-mock-row"><span>Recipient A</span><span className="lp-mask"><i style={{ width: '78%' }} /></span><small>0xA1...11CE</small></div>
                <div className="lp-payroll-mock-row"><span>Recipient B</span><span className="lp-mask"><i style={{ width: '54%' }} /></span><small>0xB0...00B</small></div>
                <div className="lp-payroll-mock-row"><span>Recipient C</span><span className="lp-mask"><i style={{ width: '66%' }} /></span><small>0xC4...92FA</small></div>
                <div className="lp-payroll-mock-foot"><ShieldCheck size={13} /> Amounts encrypted onchain <span>8/12 claimed</span></div>
              </div>
              <div className="lp-visual-glow" />
            </div>
            <div className="lp-problem-copy">
              <Eyebrow>The public payroll problem</Eyebrow>
              <h2>Your payment history should not be your <em>compensation history.</em></h2>
              <p>Public chains make settlement easy to verify. They also make every amount easy to inspect. PayFlow Private separates the proof of payment from the exposure of a person’s salary.</p>
              <div className="lp-compare">
                <div className="lp-compare-row lp-compare-public">
                  <span><CircleAlert size={15} /> Normal transfer</span>
                  <b>7,500.00 USDT</b>
                </div>
                <div className="lp-compare-row lp-compare-private">
                  <span><ShieldCheck size={15} /> PayFlow Private</span>
                  <b><LockKeyhole size={14} /> Encrypted amount</b>
                </div>
              </div>
              <a className="lp-text-link" href="#features">Explore the privacy boundary <ArrowRight size={15} /></a>
            </div>
          </div>
        </section>

        <section id="features" className="lp-section lp-dark-section">
          <div className="lp-dark-glow" />
          <div className="lp-section-inner">
            <div className="lp-split-heading lp-reveal">
              <div>
                <Eyebrow dark>Built around the privacy boundary</Eyebrow>
                <h2>Encrypted by default. <em>Verifiable by design.</em></h2>
              </div>
              <p>Every part of the workflow reinforces one idea: financial privacy should be the default, while accountability stays available to the people who need it.</p>
            </div>
            <div className="lp-feature-grid">
              <FeatureCard icon={<ShieldCheck size={20} />} index="01" title="Encrypted amounts" copy="Payment values remain encrypted in the contract and masked in public views. Only authorized wallets can request a decryption." metric="euint64 state" />
              <FeatureCard icon={<KeyRound size={20} />} index="02" title="Recipient-scoped access" copy="A wallet can reveal its own payment without gaining access to someone else’s. Access is enforced by the contract ACL." metric="FHE permissions" />
              <FeatureCard icon={<CheckCircle2 size={20} />} index="03" title="Duplicate-claim protection" copy="The contract records each claim and rejects a second attempt, so the same payment cannot be collected twice." metric="Onchain claim state" />
            </div>
          </div>
        </section>

        <section id="how-it-works" className="lp-section lp-process">
          <div className="lp-section-inner">
            <div className="lp-centered-heading lp-reveal">
              <Eyebrow>A calmer payment flow</Eyebrow>
              <h2>Private by default. Familiar at <em>every step.</em></h2>
              <p>Encryption is part of the workflow, not a second product to learn.</p>
            </div>
            <div className="lp-steps-grid">
              <StepCard number="01" icon={<WalletCards size={19} />} title="Create a payroll run" copy="Add recipient wallets and amounts in a familiar payroll flow." />
              <StepCard number="02" icon={<LockKeyhole size={19} />} title="Encrypt before sending" copy="Amounts become encrypted inputs before they leave the administrator’s device." />
              <StepCard number="03" icon={<Banknote size={19} />} title="Fund and settle" copy="The encrypted run total moves into the contract without publishing any value." />
              <StepCard number="04" icon={<Eye size={19} />} title="Recipient reveals" copy="Each recipient signs an authorized decryption request for their own payment only." />
            </div>
          </div>
        </section>

        <section id="use-cases" className="lp-section lp-use-cases">
          <div className="lp-section-inner">
            <div className="lp-centered-heading lp-reveal">
              <Eyebrow>Use cases</Eyebrow>
              <h2>Built for teams that pay onchain <em>without leaking rates.</em></h2>
              <p>One private payment path for the people running payroll and the people receiving it.</p>
            </div>
            <div className="lp-usecase-grid">
              <article className="lp-usecase-card lp-reveal">
                <span className="lp-usecase-icon"><UsersRound size={20} /></span>
                <h3>DAOs & onchain teams</h3>
                <p>Run contributor payroll with verifiable settlement and private compensation.</p>
                <span className="lp-usecase-tag">Payroll runs · Claims</span>
              </article>
              <article className="lp-usecase-card lp-reveal">
                <span className="lp-usecase-icon"><Banknote size={20} /></span>
                <h3>Contributors & contractors</h3>
                <p>Claim your own payment and reveal the amount only to your authorized wallet.</p>
                <span className="lp-usecase-tag">Wallet-scoped reveal</span>
              </article>
              <article className="lp-usecase-card lp-reveal">
                <span className="lp-usecase-icon"><ShieldCheck size={20} /></span>
                <h3>Treasury administrators</h3>
                <p>Approve, fund, and track runs with encrypted totals and a clear lifecycle.</p>
                <span className="lp-usecase-tag">Operator limits · Reclaim</span>
              </article>
            </div>
          </div>
        </section>

        <section id="architecture" className="lp-section lp-architecture">
          <div className="lp-section-inner lp-architecture-grid lp-reveal">
            <div className="lp-architecture-copy">
              <Eyebrow>Under the hood</Eyebrow>
              <h2>Public settlement. <em>Private financial state.</em></h2>
              <p>PayFlow Private connects a familiar web experience to Zama’s FHE-enabled contracts on BNB Smart Chain. The contract stores encrypted handles, enforces recipient permissions, and settles through an ERC-7984 confidential token adapter.</p>
              <div className="lp-architecture-list">
                <div><span><Check size={14} /></span><div><b>Public metadata stays legible</b><small>Run IDs, statuses, counts, and funding references remain verifiable.</small></div></div>
                <div><span><Check size={14} /></span><div><b>Confidential values stay hidden</b><small>Amounts are stored as encrypted euint64 handles and revealed only by authorized wallets.</small></div></div>
                <div><span><Check size={14} /></span><div><b>Claims are idempotent</b><small>The contract marks each payment as claimed before settlement completes.</small></div></div>
              </div>
              <a className="lp-text-link" href="/app">Explore the demo <ArrowRight size={15} /></a>
            </div>
            <div className="lp-architecture-diagram">
              <div className="lp-diagram-head"><span className="lp-pill lp-pill-dark"><span className="lp-live-dot" /> BNB testnet</span><span className="lp-diagram-title">Confidential payment path</span></div>
              <div className="lp-diagram-flow">
                <div className="lp-diagram-node"><span className="lp-diagram-icon"><WalletCards size={19} /></span><b>Wallet</b><small>Sign & authorize</small></div>
                <div className="lp-diagram-connector"><span /></div>
                <div className="lp-diagram-node lp-diagram-node-highlight"><span className="lp-diagram-icon"><Sparkles size={19} /></span><b>Zama SDK</b><small>Encrypt & decrypt</small></div>
                <div className="lp-diagram-connector"><span /></div>
                <div className="lp-diagram-node"><span className="lp-diagram-icon"><Banknote size={19} /></span><b>Payroll contract</b><small>Compute privately</small></div>
              </div>
              <div className="lp-diagram-foot"><span><span className="lp-live-dot" /> Public settlement</span><span><ShieldCheck size={13} /> Encrypted payment state</span></div>
            </div>
          </div>
        </section>

        <section id="security" className="lp-section lp-security">
          <div className="lp-section-inner lp-security-grid lp-reveal">
            <div className="lp-security-copy">
              <Eyebrow>Security & trust</Eyebrow>
              <h2>Privacy enforced by the contract, <em>not by CSS.</em></h2>
              <p>Visual masking is only the interface. Contract ACL permissions, encrypted handles, and idempotent claim state are the actual boundary.</p>
              <a className="lp-text-link" href="/docs#security-and-limits">Read the security model <ArrowRight size={15} /></a>
            </div>
            <div className="lp-security-card">
              <div className="lp-security-item"><span><LockKeyhole size={16} /></span><div><b>Encrypted amounts onchain</b><small>Payment values are stored as euint64 handles, never plaintext.</small></div></div>
              <div className="lp-security-item"><span><KeyRound size={16} /></span><div><b>Recipient-scoped ACL</b><small>Only the contract, recipient, and administrator can decrypt a payment.</small></div></div>
              <div className="lp-security-item"><span><ReceiptText size={16} /></span><div><b>Public metadata only</b><small>Run statuses, counts, and events stay verifiable without amounts.</small></div></div>
              <div className="lp-security-item"><span><CheckCircle2 size={16} /></span><div><b>Claims are idempotent</b><small>Duplicate claims revert and unclaimed funds can be reclaimed after expiry.</small></div></div>
            </div>
          </div>
        </section>

        <section id="documentation" className="lp-section lp-resources">
          <div className="lp-section-inner">
            <div className="lp-split-heading lp-reveal">
              <div>
                <Eyebrow>Documentation</Eyebrow>
                <h2>Understand the product before you <em>connect a wallet.</em></h2>
              </div>
              <p>Product and technical guides for teams evaluating confidential payroll onchain.</p>
            </div>
            <div className="lp-doc-grid">
              <DocCard icon={<LayoutDashboard size={18} />} title="Overview" copy="Product scope and the public payroll problem" href="/docs#overview" />
              <DocCard icon={<Zap size={18} />} title="Integration" copy="SDK, contract flow, and settlement adapter" href="/docs#architecture" />
              <DocCard icon={<FileText size={18} />} title="Privacy model" copy="What is public, what is encrypted, and why" href="/docs#features" />
              <DocCard icon={<CircleHelp size={18} />} title="FAQ" copy="Common questions from admins and contributors" href="/docs#faq" />
            </div>
          </div>
        </section>

        <section id="getting-started" className="lp-section lp-getting-started">
          <div className="lp-section-inner lp-getting-grid lp-reveal">
            <div className="lp-getting-copy">
              <Eyebrow dark>Getting started</Eyebrow>
              <h2>From clone to confidential payroll in <em>three commands.</em></h2>
              <p>Run the local FHEVM tests, start the frontend, and connect a wallet on BNB testnet when you are ready to deploy.</p>
              <div className="lp-getting-actions">
                <a className="lp-btn lp-btn-accent" href="/app">Open the demo <ArrowRight size={15} /></a>
                <a className="lp-btn lp-btn-outline" href="/docs">Read the docs <BookOpen size={15} /></a>
              </div>
            </div>
            <div className="lp-terminal">
              <div className="lp-terminal-bar"><span /><span /><span /><small>payflow-private</small></div>
              <div className="lp-terminal-body">
                <div><span className="lp-term-prompt">$</span><span>npm ci</span></div>
                <div><span className="lp-term-prompt">$</span><span>npm run contracts:test</span></div>
                <div className="lp-term-output"><CheckCircle2 size={13} /> 11 passing</div>
                <div><span className="lp-term-prompt">$</span><span>npm run dev</span></div>
                <div className="lp-term-output"><span className="lp-live-dot" /> localhost:5173</div>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="lp-section lp-faq">
          <div className="lp-section-inner lp-faq-grid lp-reveal">
            <div>
              <Eyebrow>Questions, answered</Eyebrow>
              <h2>Privacy should not feel <em>mysterious.</em></h2>
              <p className="lp-faq-intro">Clear answers for administrators, contributors, and curious observers.</p>
            </div>
            <div className="lp-faq-list">
              {faqs.map(([question, answer], index) => (
                <div className={`lp-faq-item lp-reveal ${faqOpen === index ? 'lp-faq-open' : ''}`} key={question}>
                  <button onClick={() => setFaqOpen(faqOpen === index ? null : index)} aria-expanded={faqOpen === index}>
                    <span>{question}</span>
                    <ChevronDown size={18} />
                  </button>
                  {faqOpen === index && <p>{answer}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-footer-cta">
          <div className="lp-footer-glow" />
          <div className="lp-footer-cta-inner lp-reveal">
            <Eyebrow dark>Private payroll for onchain teams</Eyebrow>
            <h2>Pay your contributors without publishing their <em>salaries.</em></h2>
            <div className="lp-footer-actions">
              <a className="lp-btn lp-btn-accent lp-btn-large" href="/app">Open the demo <ArrowRight size={17} /></a>
              <a className="lp-btn lp-btn-outline lp-btn-large" href="/docs">Explore documentation <ArrowUpRight size={16} /></a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-brand"><BrandMark /><p>Private payroll for onchain teams.</p></div>
          <div className="lp-footer-links">
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#use-cases">Use cases</a>
            <a href="#architecture">Architecture</a>
            <a href="#security">Security</a>
            <a href="/docs">Documentation</a>
            <a href="/workspace">Workspace</a>
            <a href="/app">Open app</a>
          </div>
          <div className="lp-footer-meta"><span><span className="lp-live-dot" /> BNB testnet</span><span>Built with Zama</span></div>
        </div>
      </footer>
    </div>
  )
}

export default LandingPage
