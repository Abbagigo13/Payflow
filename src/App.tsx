import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { isAddress, parseUnits, type Address } from 'viem'
import {
  Activity,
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
  Clock3,
  Eye,
  EyeOff,
  LayoutDashboard,
  LifeBuoy,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react'
import DocsPage from './DocsPage'
import VerifyPage from './VerifyPage'
import WorkspaceDisabled from './WorkspaceDisabled'
import { exportRunCsv } from './lib/exportRun'
import { GITHUB_URL, WORKSPACE_ENABLED } from './lib/site'
import { PrivacyPage, TermsPage } from './LegalPages'
import { SlimFooter } from './SiteFooter'
import LandingPage from './LandingPage'
import WalletConnectModal from './WalletConnectModal'
import WorkspacePage from './WorkspacePage'
import { checkTreasuryApproval } from './lib/backend'
import { administratorMismatchMessage, errorMessage, formatClaimDeadline, formatTokenAmount, isClaimWindowClosed, isClaimWindowClosedError, isContractAdministrator, mapContractError, mapOnChainActivity, mapOnChainPayment, mapOnChainRun, type ActivityItem, type PayrollRun, type Payment, type RunStatus } from './lib/display'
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
  readPayrollAdministrator,
  reclaimUnclaimedOnChain,
  revealPaymentOnChain,
} from './lib/privatePayroll'
import { getTestTokensOnChain } from './lib/testTokens'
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
  { id: 'P-2048-A', run: 'December contributors', date: 'Dec 15, 2026', status: 'Claimable', amount: '2,400.00 cUSDCMock', tx: '0x8c...a91f' },
  { id: 'P-2047-A', run: 'Protocol design team', date: 'Dec 01, 2026', status: 'Claimed', amount: '1,850.00 cUSDCMock', tx: '0x17...d20e' },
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

function ConfirmDialog({ title, message, confirmLabel, onConfirm, onClose }: { title: string; message: string; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  return <div className="confirm-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
      <span className="confirm-icon"><CircleAlert size={20} /></span>
      <h3 id="confirm-dialog-title">{title}</h3>
      <p>{message}</p>
      <div className="confirm-actions">
        <Button variant="ghost" size="sm" onClick={onClose}>Keep run</Button>
        <Button size="sm" onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</Button>
      </div>
    </section>
  </div>
}

function AppShell() {
  const contractAddress = payrollContractAddress()
  const liveConfigured = Boolean(contractAddress)
  const workspaceName = liveConfigured ? 'Payroll workspace' : 'Northstar Labs'
  const workspaceSubtitle = liveConfigured ? 'Onchain payroll' : 'Private payroll'
  const workspaceAvatar = liveConfigured ? 'P' : 'N'
  const [connected, setConnected] = useState(false)
  const [walletAddress, setWalletAddress] = useState<string | null>(null)
  const [walletMode, setWalletMode] = useState<'wallet' | 'demo' | null>(null)
  const [walletClient, setWalletClient] = useState<WalletClient | null>(null)
  const [publicClient, setPublicClient] = useState<PublicClient | null>(null)
  const [chainOk, setChainOk] = useState(false)
  const [role, setRole] = useState<Role>('admin')
  const [navHash, setNavHash] = useState(() => window.location.hash)
  const activeNav: 'overview' | 'runs' | 'recipients' = role === 'recipient' ? 'recipients' : navHash === '#runs' ? 'runs' : 'overview'
  const goTo = (target: 'overview' | 'runs' | 'recipients') => {
    const nextRole: Role = target === 'recipients' ? 'recipient' : 'admin'
    const hash = target === 'overview' ? '#overview' : target === 'runs' ? '#runs' : '#recipient'
    setRole(nextRole)
    setNavHash(hash)
    setMobileNav(false)
    window.history.replaceState(null, '', `/app${hash}`)
    // The target section may only exist after the role switch has rendered.
    window.setTimeout(() => {
      if (target === 'overview' || target === 'recipients') window.scrollTo({ top: 0, behavior: 'smooth' })
      else document.getElementById('runs')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }
  useEffect(() => {
    // Keep the highlighted tab and the view in step with the address bar (reload, back button, shared link).
    const sync = () => {
      const hash = window.location.hash
      setNavHash(hash)
      if (hash === '#recipient') setRole('recipient')
      else if (hash === '#runs' || hash === '#overview') setRole('admin')
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const [runs, setRuns] = useState<PayrollRun[]>(() => liveConfigured ? [] : initialRuns)
  const [activities, setActivities] = useState<ActivityItem[]>(() => liveConfigured ? [] : initialActivities)
  const [payments, setPayments] = useState<Payment[]>(() => liveConfigured ? [] : initialPayments)
  const [activeRun, setActiveRun] = useState<PayrollRun | null>(null)
  const [mobileNav, setMobileNav] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error'; txHash?: string } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [fundingStep, setFundingStep] = useState<string | null>(null)
  const [chainLoading, setChainLoading] = useState(false)
  const [liveDataLoaded, setLiveDataLoaded] = useState(false)
  const [chainError, setChainError] = useState<string | null>(null)
  const [activityUnavailable, setActivityUnavailable] = useState(false)
  const [contractAdministrator, setContractAdministrator] = useState<Address | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [walletModalOpen, setWalletModalOpen] = useState(false)
  const [walletConnectingId, setWalletConnectingId] = useState<WalletId | null>(null)
  const [walletModalError, setWalletModalError] = useState<string | null>(null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)

  const realMode = connected && walletMode === 'wallet' && chainOk && Boolean(contractAddress) && Boolean(walletClient) && Boolean(publicClient)
  const account = walletAddress as Address | undefined
  const adminMismatch = Boolean(realMode && account && contractAdministrator && !isContractAdministrator(account, contractAdministrator))
  const adminMismatchText = adminMismatch && account && contractAdministrator ? administratorMismatchMessage(account, contractAdministrator) : null
  const adminBlocked = Boolean(realMode && (!contractAdministrator || (account && !isContractAdministrator(account, contractAdministrator))))
  const adminWarning = adminMismatchText ?? (realMode && !contractAdministrator ? 'Contract administrator could not be verified. Retry loading before sending admin transactions.' : null)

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
    setRuns(liveConfigured ? [] : initialRuns)
    setActivities(liveConfigured ? [] : initialActivities)
    setPayments(liveConfigured ? [] : initialPayments)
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

  const connectDemo = () => {
    if (liveConfigured) {
      setWalletModalOpen(false)
      setWalletModalError(null)
      showToast('Demo mode is unavailable while a payroll contract is configured', 'error')
      return
    }
    setConnected(true)
    setWalletMode('demo')
    setWalletAddress(null)
    setWalletClient(null)
    setPublicClient(null)
    setChainOk(false)
    setWalletModalOpen(false)
    setWalletModalError(null)
    setActiveRun(null)
    setRuns(initialRuns)
    setActivities(initialActivities)
    setPayments(initialPayments)
    setRefreshKey(0)
    showToast('Using demo mode')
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
    if (!realMode || !contractAddress || !publicClient) {
      setContractAdministrator(null)
      return
    }
    let cancelled = false
    readPayrollAdministrator(publicClient, contractAddress)
      .then((administrator) => {
        if (!cancelled) setContractAdministrator(administrator)
      })
      .catch((error) => {
        if (!cancelled) {
          setContractAdministrator(null)
          setChainError(`Could not read contract administrator: ${errorMessage(error)}`)
        }
      })
    return () => {
      cancelled = true
    }
  }, [realMode, contractAddress, publicClient, refreshKey])

  useEffect(() => {
    if (!realMode || !contractAddress || !publicClient || !account) return
    let cancelled = false
    setChainError(null)
    setActivityUnavailable(false)
    setChainLoading(true)
    setLiveDataLoaded(false)
    setRuns([])
    setActivities([])
    setPayments([])
    const load = async () => {
      try {
        if (role === 'admin') {
          const [runsResult, activityResult] = await Promise.allSettled([
            readOnChainRuns(publicClient, contractAddress),
            readOnChainActivity(publicClient, contractAddress),
          ])
          if (cancelled) return
          if (runsResult.status === 'rejected') {
            const message = errorMessage(runsResult.reason)
            setRuns([])
            setActivities([])
            setChainError(message)
            showToast(`Could not load on-chain runs: ${message}`, 'error')
            return
          }
          setRuns(runsResult.value.map(mapOnChainRun))
          if (activityResult.status === 'fulfilled') {
            setActivities(activityResult.value.map(mapOnChainActivity))
            setActivityUnavailable(false)
          } else {
            setActivities([])
            setActivityUnavailable(true)
          }
        } else {
          const chainPayments = await readOnChainRecipientPayments(publicClient, contractAddress, account)
          if (cancelled) return
          setPayments(chainPayments.map(mapOnChainPayment))
        }
      } catch (error) {
        if (!cancelled) {
          const message = errorMessage(error)
          setChainError(message)
          if (role === 'admin') {
            setRuns([])
            setActivities([])
          } else {
            setPayments([])
          }
          showToast(`Could not load on-chain data: ${message}`, 'error')
        }
      } finally {
        if (!cancelled) {
          setChainLoading(false)
          setLiveDataLoaded(true)
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [realMode, role, contractAddress, publicClient, account, refreshKey])

  const fundRun = async (id: string) => {
    if (!ensureAdministrator()) return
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
      if (!(await requireTreasuryApproval('fund_run', run.chainRunId))) return
      setBusyAction(`fund-${id}`)
      setFundingStep('Checking balance')
      try {
        const result = await fundPayrollRunOnChain({
          walletClient,
          publicClient,
          contractAddress,
          runId: run.chainRunId,
          account,
          onProgress: (step) => setFundingStep(step),
        })
        if (!result.funded) {
          showToast('Funding did not fully go through. The run is still Approved and nothing was lost. Top up your balance and fund again.', 'error', result.hash)
        } else {
          showToast('Payroll run funded on-chain', 'success', result.hash)
          setActiveRun((current) => current && current.id === id ? { ...current, status: 'Funded' } : current)
        }
        setRefreshKey((key) => key + 1)
      } catch (error) {
        const friendly = mapContractError(error)
        if (friendly) {
          showToast(friendly, 'error')
        } else {
          const message = errorMessage(error)
          showToast(message.startsWith("Your confidential token balance is lower than this run's total") ? message : `Funding failed: ${message}`, 'error')
        }
      } finally {
        setBusyAction(null)
        setFundingStep(null)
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
        const friendly = mapContractError(error) ?? (isClaimWindowClosedError(error) ? 'The claim window for this run has closed.' : null)
        showToast(friendly ?? `Claim failed: ${errorMessage(error)}`, 'error')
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
    return '7,500.00 cUSDCMock'
  }

  const syncActiveRun = async (chainRunId: number) => {
    if (!publicClient || !contractAddress) return
    try {
      const run = await readOnChainRun(publicClient, contractAddress, chainRunId)
      setActiveRun(mapOnChainRun(run))
    } catch {}
  }

  const ensureAdministrator = (): boolean => {
    if (adminWarning) {
      showToast(adminWarning, 'error')
      return false
    }
    return true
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

  const requireTreasuryApproval = async (actionType: 'fund_run' | 'reclaim_unclaimed', runId: number): Promise<boolean> => {
    const token = window.localStorage.getItem('payflow_workspace_token')
    const orgId = Number.parseInt(window.localStorage.getItem('payflow_workspace_org') ?? '', 10)
    if (!token || !Number.isInteger(orgId) || orgId <= 0) return true
    try {
      const check = await checkTreasuryApproval(token, orgId, actionType, runId)
      if (!check.required || check.approved) return true
      const actionLabel = actionType === 'fund_run' ? 'funding' : 'reclaim'
      showToast(check.status === 'pending'
        ? `Treasury approval is pending for this ${actionLabel} action. Approve it in Workspace.`
        : `Treasury approval is required. Request and approve this ${actionLabel} action in Workspace first.`, 'error')
      return false
    } catch (error) {
      showToast(`Could not verify treasury approval policy: ${errorMessage(error)}`, 'error')
      return false
    }
  }

  const getTestTokens = async () => {
    if (!ensureLiveReady('get test tokens')) return
    if (realMode && walletClient && publicClient && contractAddress && account) {
      setBusyAction('test-tokens')
      try {
        const hash = await getTestTokensOnChain({ walletClient, publicClient, contractAddress, account, onProgress: (step) => setFundingStep(step) })
        showToast('1,000 cUSDCMock added to your wallet', 'success', hash)
      } catch (error) {
        showToast(mapContractError(error) ?? `Getting test tokens failed: ${errorMessage(error)}`, 'error')
      } finally {
        setBusyAction(null)
        setFundingStep(null)
      }
    }
  }

  const createRun = async () => {
    if (!ensureAdministrator()) return
    if (!ensureLiveReady('create a payroll run')) return
    if (realMode && walletClient && publicClient && contractAddress && account) {
      setBusyAction('create-run')
      try {
        const hash = await createPayrollRunOnChain({ walletClient, publicClient, contractAddress, account })
        showToast('Payroll run created on-chain', 'success', hash)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        showToast(mapContractError(error) ?? `Create run failed: ${errorMessage(error)}`, 'error')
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
    if (!ensureAdministrator()) return false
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
        showToast(mapContractError(error) ?? `Add payment failed: ${errorMessage(error)}`, 'error')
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
    if (!ensureAdministrator()) return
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
        showToast(mapContractError(error) ?? `Approval failed: ${errorMessage(error)}`, 'error')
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
    if (!ensureAdministrator()) return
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
        showToast(mapContractError(error) ?? `Cancellation failed: ${errorMessage(error)}`, 'error')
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

  const exportCsvFor = async (run: PayrollRun, withAmounts: boolean) => {
    if (!publicClient || !contractAddress || run.chainRunId === undefined) return
    try {
      await exportRunCsv({
        publicClient,
        contractAddress,
        runId: run.chainRunId,
        withAmounts: withAmounts && walletClient && account ? { walletClient, account } : undefined,
      })
      showToast(withAmounts ? 'CSV with amounts saved to your device' : 'CSV saved to your device', 'success')
    } catch (error) {
      showToast(`Export failed: ${errorMessage(error)}`, 'error')
    }
  }

  const reclaimRun = async (runId: string) => {
    if (!ensureAdministrator()) return
    if (!ensureLiveReady('reclaim unclaimed funds')) return
    const run = runs.find((item) => item.id === runId)
    if (realMode && run?.chainRunId !== undefined && walletClient && publicClient && contractAddress && account) {
      if (!(await requireTreasuryApproval('reclaim_unclaimed', run.chainRunId))) return
      setBusyAction(`reclaim-${runId}`)
      try {
        const hash = await reclaimUnclaimedOnChain({
          walletClient,
          publicClient,
          contractAddress,
          runId: run.chainRunId,
          account,
        })
        showToast('Unclaimed funds reclaimed on-chain', 'success', hash)
        await syncActiveRun(run.chainRunId)
        setRefreshKey((key) => key + 1)
      } catch (error) {
        showToast(mapContractError(error) ?? `Reclaim failed: ${errorMessage(error)}`, 'error')
      } finally {
        setBusyAction(null)
      }
      return
    }
    setRuns((current) => current.map((item) => item.id === runId ? { ...item, status: 'Expired' } : item))
    setActiveRun((current) => current && current.id === runId ? { ...current, status: 'Expired' } : current)
    setActivities((current) => [{ title: 'Unclaimed funds reclaimed', detail: run?.name ?? 'Payroll run', time: 'Just now', icon: 'funded' }, ...current])
    showToast('Unclaimed funds reclaimed in demo mode')
  }

  return <div className="app-shell">
    <aside className={`app-sidebar ${mobileNav ? 'app-sidebar-open' : ''}`}>
      <div className="sidebar-top"><BrandMark /><button className="sidebar-close" onClick={() => setMobileNav(false)} aria-label="Close navigation"><PanelLeftClose size={18} /></button></div>
      <div className="sidebar-context"><span className="context-label">Workspace</span><button className="workspace-switcher"><span className="workspace-avatar">{workspaceAvatar}</span><span><b>{workspaceName}</b><small>{workspaceSubtitle}</small></span><ChevronDown size={15} /></button></div>
      <nav className="app-nav"><span className="nav-label">Manage</span><a href="#overview" className={`app-nav-item ${activeNav === 'overview' ? 'nav-active' : ''}`} aria-current={activeNav === 'overview' ? 'page' : undefined} onClick={(event) => { event.preventDefault(); goTo('overview') }}><LayoutDashboard size={17} /> Overview</a><a href="#runs" className={`app-nav-item ${activeNav === 'runs' ? 'nav-active' : ''}`} aria-current={activeNav === 'runs' ? 'page' : undefined} onClick={(event) => { event.preventDefault(); goTo('runs') }}><ReceiptText size={17} /> Payroll runs {role === 'admin' && (!realMode || liveDataLoaded) && <span className="nav-count">{runs.length}</span>}</a><a href="#recipient" className={`app-nav-item ${activeNav === 'recipients' ? 'nav-active' : ''}`} aria-current={activeNav === 'recipients' ? 'page' : undefined} onClick={(event) => { event.preventDefault(); goTo('recipients') }}><UsersRound size={17} /> Recipients</a><span className="nav-label nav-label-spaced">Resources</span>{WORKSPACE_ENABLED && <a className="app-nav-item" href="/workspace"><ShieldCheck size={17} /> Workspace</a>}<a className="app-nav-item" href="/verify"><ReceiptText size={17} /> Verify a run</a><a className="app-nav-item" href="/docs"><BookOpen size={17} /> Documentation</a><a className="app-nav-item" href={`${GITHUB_URL}/issues`} target="_blank" rel="noreferrer"><LifeBuoy size={17} /> Support</a></nav>
      <div className="drawer-role" role="group" aria-label="Switch view"><span className="nav-label">View</span><div className="drawer-role-buttons"><button type="button" className={role === 'admin' ? 'drawer-role-active' : ''} aria-pressed={role === 'admin'} onClick={() => goTo('overview')}>Administrator view</button><button type="button" className={role === 'recipient' ? 'drawer-role-active' : ''} aria-pressed={role === 'recipient'} onClick={() => goTo('recipients')}>Recipient view</button></div></div><div className="sidebar-bottom"><div className="network-card"><span className="live-dot" /><span><b>BNB testnet</b><small>{liveConfigured ? 'Connected environment' : 'Demo environment'}</small></span></div><div className="sidebar-wallet"><span className="wallet-avatar">{connected ? 'U' : '?'}</span><span><b>{connected ? (walletMode === 'demo' ? 'Demo wallet' : 'Connected wallet') : 'Guest mode'}</b><small className="mono">{connected ? (walletAddress ? shortAddress(walletAddress) : '0x71...A91C') : 'Not connected'}</small></span><MoreHorizontal size={17} /></div></div>
    </aside>
    {mobileNav && <button className="sidebar-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}

    <div className="app-main">
      <header className="app-topbar"><div className="app-topbar-left"><button className="mobile-nav-trigger" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={21} /></button><span className="mobile-brand"><BrandMark /></span><div className="breadcrumbs"><span>{workspaceName}</span><ArrowRight size={13} /><b>{activeNav === 'runs' ? 'Payroll runs' : activeNav === 'overview' ? 'Overview' : 'My payments'}</b></div></div><div className="app-topbar-actions"><button className="testnet-pill" onClick={() => { if (connected && walletMode === 'wallet' && !chainOk) { switchToPayflowChain().then(() => { setChainOk(true); showToast('Network switched to BNB testnet') }).catch(() => showToast('Could not switch network')) } }}><span className="live-dot" /> {connected && walletMode === 'wallet' && !chainOk ? 'Switch to BNB testnet' : 'BNB testnet'}</button><button className="role-toggle" onClick={() => goTo(role === 'admin' ? 'recipients' : 'overview')}><span className="role-toggle-dot" /> View as {role === 'admin' ? 'recipient' : 'admin'} <ChevronDown size={14} /></button>{connected ? <div className="wallet-menu-wrap"><button className="connected-wallet" onClick={() => setAccountMenuOpen((open) => !open)}><span className="wallet-avatar">U</span><span className="mono">{walletAddress ? shortAddress(walletAddress) : '0x71...A91C'}</span><ChevronDown size={14} /></button>{accountMenuOpen && <><button className="wallet-menu-backdrop" onClick={() => setAccountMenuOpen(false)} aria-label="Close wallet menu" /><div className="wallet-menu"><div className="wallet-menu-head"><span className="wallet-avatar">U</span><span><b>{walletMode === 'demo' ? 'Demo wallet' : 'Connected wallet'}</b><small className="mono">{walletAddress ? shortAddress(walletAddress) : 'Demo mode'}</small></span></div><div className="wallet-menu-status"><span className="live-dot" />{walletMode === 'demo' ? 'Demo mode' : chainOk ? 'BNB testnet' : 'Wrong network'}</div><button className="wallet-menu-disconnect" onClick={() => { void disconnectWallet() }}><LogOut size={15} /> Disconnect</button></div></>}</div> : <Button size="sm" variant="secondary" onClick={() => { void connectWallet() }} icon={<WalletCards size={15} />}>Connect wallet</Button>}</div></header>
      <main className="app-content">{chainError && <div className="connect-banner load-error-banner"><div className="connect-banner-icon"><CircleAlert size={22} /></div><div><b>Could not load on-chain data</b><p>{chainError}</p></div><Button size="sm" variant="secondary" onClick={() => { setChainError(null); setRefreshKey((key) => key + 1) }} icon={<RefreshCw size={15} />}>Retry</Button></div>}{role === 'admin' ? <AdminDashboard runs={runs} activities={activities} connected={connected} loading={chainLoading || (realMode && !liveDataLoaded)} realMode={realMode} liveConfigured={liveConfigured} adminWarning={adminWarning} adminBlocked={adminBlocked} activityUnavailable={activityUnavailable} busyAction={busyAction} onConnect={() => { void connectWallet() }} onSelectRun={setActiveRun} onFundRun={fundRun} onNewRun={createRun} onGetTestTokens={getTestTokens} progressStep={fundingStep} /> : <RecipientDashboard payments={payments} connected={connected} loading={chainLoading || (realMode && !liveDataLoaded)} realMode={realMode} liveConfigured={liveConfigured} walletAddress={walletAddress} busyAction={busyAction} onConnect={() => { void connectWallet() }} onClaim={claimPayment} onReveal={revealPayment} />}<SlimFooter /></main>
      <nav className="mobile-bottom-nav"><a href="#overview" className={activeNav === 'overview' ? 'bottom-active' : ''} onClick={(event) => { event.preventDefault(); goTo('overview') }}><LayoutDashboard size={18} /><span>Overview</span></a><a href="#runs" className={activeNav === 'runs' ? 'bottom-active' : ''} onClick={(event) => { event.preventDefault(); goTo('runs') }}><ReceiptText size={18} /><span>Runs</span></a><a href="#recipient" className={activeNav === 'recipients' ? 'bottom-active' : ''} onClick={(event) => { event.preventDefault(); goTo('recipients') }}><UsersRound size={18} /><span>Payments</span></a><a href="/docs"><BookOpen size={18} /><span>Docs</span></a></nav>
    </div>
    {activeRun && <RunDetail run={activeRun} connected={connected} realMode={realMode} adminWarning={adminWarning} adminBlocked={adminBlocked} busyAction={busyAction} funding={busyAction === `fund-${activeRun.id}`} fundingStep={fundingStep} runActivity={activeRun.chainRunId !== undefined ? activities.filter((item) => item.runId === activeRun.chainRunId) : []} onClose={() => setActiveRun(null)} onFund={() => { void fundRun(activeRun.id) }} onRevealRecipient={(recipient) => revealRecipientAmount(activeRun, recipient)} onAddPayment={(recipient, amount) => addPayment(activeRun.id, recipient, amount)} onApprove={() => { void approveRun(activeRun.id) }} onCancel={() => { void cancelRun(activeRun.id) }} onReclaim={() => { void reclaimRun(activeRun.id) }} onExportCsv={(withAmounts) => exportCsvFor(activeRun, withAmounts)} />}
    {toast && <div className={`toast toast-${toast.tone}`}>{toast.tone === 'error' ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}<span>{toast.message}</span>{toast.txHash && <a href={explorerTransactionUrl(toast.txHash)} target="_blank" rel="noreferrer">View tx <ArrowUpRight size={13} /></a>}</div>}
    {walletModalOpen && <WalletConnectModal connectingId={walletConnectingId} error={walletModalError} onClose={() => { if (!walletConnectingId) { setWalletModalOpen(false); setWalletModalError(null) } }} onSelect={(walletId) => { void connectWallet(walletId) }} onDemo={connectDemo} allowDemo={!liveConfigured} />}
  </div>
}

function AdminDashboard({ runs, activities, connected, loading, realMode, liveConfigured, adminWarning, adminBlocked, activityUnavailable, busyAction, onConnect, onSelectRun, onFundRun, onNewRun, onGetTestTokens, progressStep }: { runs: PayrollRun[]; activities: ActivityItem[]; connected: boolean; loading: boolean; realMode: boolean; liveConfigured: boolean; adminWarning: string | null; adminBlocked: boolean; activityUnavailable: boolean; busyAction: string | null; onConnect: () => void; onSelectRun: (run: PayrollRun) => void; onFundRun: (id: string) => void; onNewRun: () => void | Promise<void>; onGetTestTokens: () => void | Promise<void>; progressStep: string | null }) {
  const active = runs.filter((run) => run.status === 'Funded' || run.status === 'Approved').length
  const pending = runs.reduce((total, run) => total + (run.recipients - run.claimed), 0)
  const totalRecipients = runs.reduce((total, run) => total + run.recipients, 0)
  const claimedPayments = runs.reduce((total, run) => total + run.claimed, 0)
  const hasRuns = runs.length > 0
  const activeDetail = !hasRuns ? 'No runs yet' : active === 0 ? 'No active runs' : `${active} ready for action`
  const recipientsDetail = !hasRuns ? 'No runs yet' : `Across ${runs.length} ${runs.length === 1 ? 'run' : 'runs'}`
  const pendingDetail = !hasRuns ? 'No runs yet' : pending === 0 ? 'No pending claims' : 'Awaiting recipient action'
  const claimedDetail = !hasRuns ? 'No runs yet' : `of ${totalRecipients} ${totalRecipients === 1 ? 'recipient' : 'recipients'}`
  return <>
    <section className="page-intro"><div><span className="eyebrow"><span className="eyebrow-line" /> Administrator workspace</span><h1>{liveConfigured ? 'Payroll runs' : 'Good afternoon, Umar'}</h1><p>{liveConfigured ? 'Manage onchain payroll runs from the configured PrivatePayroll contract.' : 'Manage private payroll runs for Northstar Labs.'}</p></div><div className="page-actions"><Button variant="secondary" size="sm" icon={<ArrowUpRight size={15} />}>View docs</Button>{liveConfigured && connected && <Button variant="secondary" size="sm" disabled={busyAction === 'test-tokens'} icon={busyAction === 'test-tokens' ? <LoaderCircle className="spin" size={15} /> : <Banknote size={15} />} onClick={() => { void onGetTestTokens() }}>{busyAction === 'test-tokens' ? (progressStep ?? 'Working…') : 'Get test tokens'}</Button>}<Button size="sm" disabled={busyAction === 'create-run' || adminBlocked} icon={busyAction === 'create-run' ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />} onClick={connected ? () => { void onNewRun() } : onConnect}>{connected ? (busyAction === 'create-run' ? 'Creating…' : 'New payroll run') : 'Connect wallet'}</Button></div></section>
    {adminWarning && <div className="connect-banner admin-warning-banner"><div className="connect-banner-icon"><CircleAlert size={22} /></div><div><b>Administrator wallet required</b><p>{adminWarning}</p></div></div>}
    {!connected && <div className="connect-banner"><div className="connect-banner-icon"><WalletCards size={22} /></div><div><b>Connect your wallet to manage payroll</b><p>{liveConfigured ? 'Connect your wallet on BNB testnet to load onchain payroll runs.' : 'Demo mode keeps the workflow local until a wallet and contract are connected.'}</p></div><Button size="sm" onClick={onConnect} icon={<ArrowRight size={15} />}>Connect wallet</Button></div>}
    <div className="metric-grid"><MetricCard icon={<ReceiptText size={18} />} label="Active payroll runs" value={String(active)} detail={activeDetail} tone="indigo" /><MetricCard icon={<UsersRound size={18} />} label="Total recipients" value={String(totalRecipients)} detail={recipientsDetail} tone="privacy" /><MetricCard icon={<Clock3 size={18} />} label="Pending claims" value={String(pending)} detail={pendingDetail} tone="warning" /><MetricCard icon={<BarChart3 size={18} />} label="Claimed payments" value={String(claimedPayments)} detail={claimedDetail} tone="success" /></div>
    <section id="runs" className="dashboard-grid"><div className="panel runs-panel"><div className="panel-header"><div><h2>Payroll runs</h2><p>Public status, private amounts.</p></div><button className="panel-menu" aria-label="More payroll run options"><MoreHorizontal size={18} /></button></div><div className="run-table"><div className="run-table-head"><span>Run</span><span>Status</span><span>Recipients</span><span>Created</span><span /></div>{loading && <div className="skeleton-list">{[0, 1, 2].map((index) => <div className="skeleton-row" key={index}><span className="skeleton-block" style={{ width: 32, height: 32, borderRadius: 9 }} /><span className="skeleton-block" style={{ flex: 1, maxWidth: 220 }} /><span className="skeleton-block" style={{ width: 70 }} /></div>)}</div>}{!loading && runs.length === 0 && <div className="empty-state">No payroll runs found on-chain yet.</div>}{runs.map((run) => <button className="run-row" key={run.id} onClick={() => onSelectRun(run)}><span className="run-name"><span className="run-icon"><ReceiptText size={16} /></span><span><b>{run.name}</b><small className="mono">{run.id}</small></span></span><StatusBadge status={run.status} /><span className="recipient-count"><b>{run.claimed}/{run.recipients}</b><small>claimed</small></span><span className="run-date">{run.created}</span><ArrowRight className="row-arrow" size={16} /></button>)}</div><div className="panel-footer"><a href="#runs">View all payroll runs <ArrowRight size={14} /></a><span><ShieldCheck size={14} /> Amounts stay encrypted</span></div></div><ActivityPanel activities={activities} loading={loading} unavailable={activityUnavailable} /></section>
  </>
}

function MetricCard({ icon, label, value, detail, tone }: { icon: ReactNode; label: string; value: string; detail: string; tone: 'indigo' | 'privacy' | 'warning' | 'success' }) {
  return <article className="metric-card"><IconBox tone={tone}>{icon}</IconBox><span className="metric-label">{label}</span><strong>{value}</strong><small>{detail}</small></article>
}

function ActivityPanel({ activities, loading = false, unavailable = false }: { activities: ActivityItem[]; loading?: boolean; unavailable?: boolean }) {
  return <aside className="panel activity-panel"><div className="panel-header"><div><h2>Recent activity</h2><p>Public events only.</p></div><Activity size={18} className="muted" /></div><div className="activity-list">{loading && [0, 1, 2].map((index) => <div className="skeleton-row" key={index}><span className="skeleton-block" style={{ width: 31, height: 31, borderRadius: 9 }} /><span className="skeleton-block" style={{ flex: 1, maxWidth: 150 }} /></div>)}{!loading && unavailable && <div className="activity-unavailable"><CircleAlert size={14} /> Activity unavailable — public events could not be loaded.</div>}{!loading && !unavailable && activities.length === 0 && <div className="empty-state">No public activity yet.</div>}{!loading && !unavailable && activities.map((item, index) => <div className={`activity-item ${item.txHash ? 'activity-link' : ''}`} onClick={() => { if (item.txHash) window.open(explorerTransactionUrl(item.txHash), '_blank', 'noreferrer') }} key={`${item.title}-${index}`}><IconBox tone={item.icon === 'claimed' ? 'success' : item.icon === 'funded' ? 'privacy' : 'indigo'}>{item.icon === 'claimed' ? <CheckCircle2 size={16} /> : item.icon === 'funded' ? <Banknote size={16} /> : <ReceiptText size={16} />}</IconBox><span><b>{item.title}</b><small>{item.detail}</small><em>{item.time}</em></span></div>)}</div><div className="activity-footer"><span className="public-dot" /> Only public metadata is shown here.</div></aside>
}

function RecipientDashboard({ payments, connected, loading, realMode, liveConfigured, walletAddress, busyAction, onConnect, onClaim, onReveal }: { payments: Payment[]; connected: boolean; loading: boolean; realMode: boolean; liveConfigured: boolean; walletAddress: string | null; busyAction: string | null; onConnect: () => void; onClaim: (id: string) => void | Promise<void>; onReveal: (payment: Payment) => Promise<string> }) {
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
    {!connected && <div className="connect-banner"><div className="connect-banner-icon"><WalletCards size={22} /></div><div><b>Connect the recipient wallet to continue</b><p>{liveConfigured ? 'Connect the recipient wallet on BNB testnet to load authorized payments.' : 'Use demo mode to preview a wallet-scoped payment experience.'}</p></div><Button size="sm" onClick={onConnect} icon={<ArrowRight size={15} />}>Connect wallet</Button></div>}
    <div className="recipient-layout"><section className="recipient-main"><div className="recipient-summary"><div><span className="metric-label">Available to claim</span><div className="masked-total"><span>••••••</span><PrivacyBadge>Authorized value</PrivacyBadge></div><small>Amounts stay encrypted until you decrypt them with your wallet.</small></div><IconBox tone="privacy"><LockKeyhole size={22} /></IconBox></div><div className="payment-list-header"><div><h2>Payment history</h2><p>Private amounts, public status.</p></div><button className="filter-button">All payments <ChevronDown size={14} /></button></div><div className="payment-list">{loading && [0, 1].map((index) => <div className="skeleton-card" key={index} />)}{!loading && payments.length === 0 && <div className="empty-state">{realMode ? 'No on-chain payments are authorized for this wallet.' : 'No payments yet.'}</div>}{!loading && payments.map((payment) => { const isRevealed = Boolean(revealed[payment.id]); const claimClosed = payment.status === 'Claimable' && isClaimWindowClosed(payment.claimDeadline ?? 0); return <article className="payment-card" key={payment.id}><div className="payment-card-top"><div className="payment-title"><span className="run-icon"><ReceiptText size={16} /></span><span><b>{payment.run}</b><small>{payment.date} · <span className="mono">{payment.id}</span></small></span></div><StatusBadge status={payment.status} /></div><div className="payment-card-body"><div><span className="metric-label">Payment amount</span><div className={`private-amount ${isRevealed ? 'amount-revealed' : ''}`}>{isRevealed ? revealed[payment.id] : revealingId === payment.id ? 'Revealing…' : 'Encrypted amount'}<PrivacyBadge>{isRevealed ? 'Visible to you' : revealingId === payment.id ? 'Decrypting' : 'Encrypted'}</PrivacyBadge></div></div><div className="payment-actions">{payment.status === 'Claimable' && payment.claimDeadline ? <span className="claim-deadline">Claim by {formatClaimDeadline(payment.claimDeadline)}</span> : null}{claimClosed ? <span className="claim-deadline claim-deadline-closed">Claim window closed</span> : null}{payment.status === 'Expired' ? <span className="claim-deadline claim-deadline-expired">Expired - unclaimed funds returned to the administrator</span> : null}{payment.status === 'Claimable' && <Button size="sm" disabled={claimClosed || busyAction === `claim-${payment.id}`} onClick={() => { void onClaim(payment.id) }} icon={busyAction === `claim-${payment.id}` ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}>{claimClosed ? 'Claim window closed' : busyAction === `claim-${payment.id}` ? 'Claiming…' : 'Claim payment'}</Button>}<button className="reveal-button" disabled={revealingId === payment.id} onClick={() => { void toggleReveal(payment) }}>{revealingId === payment.id ? <LoaderCircle className="spin" size={15} /> : isRevealed ? <EyeOff size={15} /> : <Eye size={15} />}{revealingId === payment.id ? 'Revealing…' : isRevealed ? 'Hide amount' : 'Reveal authorized amount'}</button></div></div>{revealErrors[payment.id] && <div className="form-error">{revealErrors[payment.id]}</div>}<div className="payment-card-footer"><span><ShieldCheck size={14} /> Authorized for <span className="mono">{walletAddress ? shortAddress(walletAddress) : '0x71...A91C'}</span></span><a href="#transaction">View transaction <ArrowUpRight size={13} /></a></div></article> })}</div></section><aside className="recipient-aside"><div className="panel privacy-panel"><IconBox tone="privacy"><ShieldCheck size={19} /></IconBox><h3>Your privacy boundary</h3><p>PayFlow Private keeps payment amounts hidden from public views. This wallet can decrypt only the values the contract authorizes it to read.</p><div className="privacy-check"><Check size={15} /><span>Amount encrypted onchain</span></div><div className="privacy-check"><Check size={15} /><span>Decryption controlled by the contract ACL</span></div><div className="privacy-check"><Check size={15} /><span>Claim status remains verifiable</span></div><a className="text-link" href="#faq">Read the FAQ <ArrowRight size={14} /></a></div><div className="panel help-panel"><CircleHelp size={18} /><div><b>Need help?</b><p>Read how authorized decryption works.</p></div><ArrowUpRight size={15} /></div></aside></div>
  </>
}

function RunDetail({ run, connected, realMode, adminWarning, adminBlocked, busyAction, funding, fundingStep, runActivity, onClose, onFund, onRevealRecipient, onAddPayment, onApprove, onCancel, onReclaim, onExportCsv }: { run: PayrollRun; connected: boolean; realMode: boolean; adminWarning: string | null; adminBlocked: boolean; busyAction: string | null; funding: boolean; fundingStep: string | null; runActivity: ActivityItem[]; onClose: () => void; onFund: () => void; onRevealRecipient: (recipient: Address) => Promise<string>; onAddPayment: (recipient: Address, amount: bigint) => Promise<boolean>; onApprove: () => void; onCancel: () => void; onReclaim: () => void; onExportCsv: (withAmounts: boolean) => Promise<void> }) {
  const [revealedAmount, setRevealedAmount] = useState<string | null>(null)
  const [revealing, setRevealing] = useState(false)
  const [revealError, setRevealError] = useState<string | null>(null)
  const [recipientInput, setRecipientInput] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'reclaim' | 'export-amounts' | null>(null)
  const [exporting, setExporting] = useState(false)
  const runExport = async (withAmounts: boolean) => {
    setExporting(true)
    try {
      await onExportCsv(withAmounts)
    } finally {
      setExporting(false)
    }
  }
  const adding = busyAction === `add-payment-${run.id}`
  const approving = busyAction === `approve-${run.id}`
  const cancelling = busyAction === `cancel-${run.id}`
  const reclaiming = busyAction === `reclaim-${run.id}`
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
      setPaymentError('Enter a valid cUSDCMock amount')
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
      setRevealedAmount(firstRecipient ? await onRevealRecipient(firstRecipient) : '7,500.00 cUSDCMock')
    } catch (error) {
      setRevealError(errorMessage(error))
    } finally {
      setRevealing(false)
    }
  }
  return <><div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="run-modal" role="dialog" aria-modal="true" aria-labelledby="run-modal-title"><div className="modal-header"><div><span className="eyebrow"><span className="eyebrow-line" /> Payroll run</span><h2 id="run-modal-title">{run.name}</h2><span className="mono muted">{run.id}</span></div><button className="modal-close" onClick={onClose} aria-label="Close run details"><X size={19} /></button></div><div className="modal-status-row"><StatusBadge status={run.status} /><span className="modal-public-note"><ShieldCheck size={14} /> Public status · private amounts</span></div><div className="modal-body"><div className="run-detail-stats"><div><span>Recipients</span><b>{run.recipients}</b></div><div><span>Claimed</span><b>{run.claimed}/{run.recipients}</b></div><div><span>Created</span><b>{run.created}</b></div></div>{adminWarning && <div className="form-error admin-warning-inline">{adminWarning}</div>}{run.status === 'Funded' && run.claimDeadline ? <div className="claim-deadline-banner"><Clock3 size={14} /> Claim deadline: <b>{formatClaimDeadline(run.claimDeadline)}</b></div> : null}<div className="modal-private-card"><div><PrivacyBadge /><h3>Recipient amounts</h3><p>Per-recipient values are hidden until an authorized reveal is requested.</p></div>{run.recipientAddresses && run.recipientAddresses.length > 0 ? run.recipientAddresses.map((address, index) => <div className="modal-recipient-row" key={address}><span className="run-icon"><UsersRound size={16} /></span><span><b>Recipient</b><small className="mono">{shortAddress(address)}</small></span>{index === 0 ? <button className="modal-reveal" disabled={revealing} onClick={() => { void revealAmount() }}>{revealedAmount ?? (revealing ? 'Decrypting…' : 'Encrypted amount')} {revealing ? <LoaderCircle className="spin" size={14} /> : revealedAmount ? <EyeOff size={14} /> : <Eye size={14} />}</button> : <span className="encrypted-cell"><LockKeyhole size={14} /> Encrypted amount</span>}</div>) : run.recipientAddresses ? <div className="empty-state">No recipients added yet.</div> : <><div className="modal-recipient-row"><span className="run-icon"><UsersRound size={16} /></span><span><b>Recipient A</b><small className="mono">0xA1...11CE</small></span><button className="modal-reveal" disabled={revealing} onClick={() => { void revealAmount() }}>{revealedAmount ?? (revealing ? 'Decrypting…' : 'Encrypted amount')} {revealing ? <LoaderCircle className="spin" size={14} /> : revealedAmount ? <EyeOff size={14} /> : <Eye size={14} />}</button></div><div className="modal-recipient-row"><span className="run-icon"><UsersRound size={16} /></span><span><b>Recipient B</b><small className="mono">0xB0...00B</small></span><span className="encrypted-cell"><LockKeyhole size={14} /> Encrypted amount</span></div></>}{revealError && <div className="form-error">{revealError}</div>}{run.status === 'Draft' && <form className="modal-payment-form" onSubmit={(event) => { void submitPayment(event) }}><div className="form-field"><label htmlFor="payment-recipient">Recipient address</label><input id="payment-recipient" value={recipientInput} onChange={(event) => setRecipientInput(event.target.value)} placeholder="0x..." disabled={adding || adminBlocked} autoComplete="off" spellCheck={false} /></div><div className="form-field"><label htmlFor="payment-amount">Amount (cUSDCMock)</label><input id="payment-amount" value={amountInput} onChange={(event) => setAmountInput(event.target.value)} placeholder="2400.00" inputMode="decimal" disabled={adding || adminBlocked} autoComplete="off" /></div>{paymentError && <div className="form-error">{paymentError}</div>}<Button type="submit" size="sm" disabled={adding || adminBlocked} icon={adding ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}>{adding ? 'Encrypting & adding…' : 'Add encrypted payment'}</Button></form>}</div><div className="modal-timeline"><div className="timeline-item timeline-done"><span><Check size={14} /></span><div><b>Payroll run created</b><small>{run.created} · transaction confirmed</small></div></div><div className={`timeline-item ${run.status !== 'Draft' ? 'timeline-done' : ''}`}><span>{run.status !== 'Draft' ? <Check size={14} /> : <Clock3 size={14} />}</span><div><b>Payroll run approved</b><small>{run.status !== 'Draft' ? 'Recipients and amounts locked' : 'Awaiting administrator approval'}</small></div></div><div className={`timeline-item ${run.status === 'Funded' || run.status === 'Completed' || run.status === 'Expired' ? 'timeline-done' : ''}`}><span>{run.status === 'Funded' || run.status === 'Completed' || run.status === 'Expired' ? <Check size={14} /> : <Banknote size={14} />}</span><div><b>Funded and claimable</b><small>{run.status === 'Expired' ? 'Claim window closed' : run.status === 'Funded' || run.status === 'Completed' ? 'Recipients can claim authorized payments' : 'Fund to make payments claimable'}</small></div></div><div className={`timeline-item ${run.status === 'Expired' ? 'timeline-done' : ''}`}><span>{run.status === 'Expired' ? <Check size={14} /> : <Clock3 size={14} />}</span><div><b>Claim window expired</b><small>{run.status === 'Expired' ? 'Unclaimed funds returned to the administrator' : 'Funded runs expire after 90 days'}</small></div></div></div><div className="run-history"><div className="run-history-head"><b>Onchain history</b><span>Public events only</span></div>{runActivity.length === 0 ? <div className="empty-state">{realMode ? 'No onchain events for this run yet.' : 'Onchain history appears in live mode.'}</div> : runActivity.map((item) => <a className="run-history-item" key={`${item.txHash}-${item.title}-${item.time}`} href={item.txHash ? explorerTransactionUrl(item.txHash) : undefined} target="_blank" rel="noreferrer"><span className="run-history-dot" /><span><b>{item.title}</b><small>{item.detail} · {item.time}</small></span>{item.txHash && <span className="run-history-tx mono">{item.txHash.slice(0, 8)}…{item.txHash.slice(-4)} <ArrowUpRight size={12} /></span>}</a>)}</div></div><div className="modal-footer"><span className="modal-footer-note"><ShieldCheck size={14} /> {fundingStep ? `${fundingStep}…` : realMode ? 'On-chain transaction · BNB testnet' : 'Demo state · no contract call yet'}</span><div className="modal-footer-actions">{run.status === 'Draft' && <Button size="sm" variant="secondary" disabled={run.recipients === 0 || approving || adding || cancelling || adminBlocked} onClick={onApprove} icon={approving ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}>{approving ? 'Approving…' : 'Approve run'}</Button>}{(run.status === 'Draft' || run.status === 'Approved') && <Button size="sm" variant="ghost" disabled={cancelling || adding || approving || funding || adminBlocked} onClick={() => setConfirmAction('cancel')} icon={cancelling ? <LoaderCircle className="spin" size={15} /> : <X size={15} />}>{cancelling ? 'Cancelling…' : 'Cancel run'}</Button>}{run.status === 'Approved' && <Button size="sm" disabled={!connected || funding || cancelling || adminBlocked} onClick={onFund} icon={funding ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}>{!connected ? 'Connect wallet' : funding ? 'Funding…' : 'Fund payroll run'}</Button>}{run.status === 'Funded' && run.claimDeadline && isClaimWindowClosed(run.claimDeadline) && <Button size="sm" variant="secondary" disabled={reclaiming || adminBlocked} onClick={() => setConfirmAction('reclaim')} icon={reclaiming ? <LoaderCircle className="spin" size={15} /> : <RefreshCw size={15} />}>{reclaiming ? 'Reclaiming…' : 'Reclaim unclaimed funds'}</Button>}{realMode && run.chainRunId !== undefined && <Button variant="secondary" size="sm" disabled={exporting} onClick={() => { void runExport(false) }} icon={exporting ? <LoaderCircle className="spin" size={15} /> : <ReceiptText size={15} />}>Export CSV</Button>}{realMode && run.chainRunId !== undefined && connected && !adminBlocked && run.recipients > 0 && <Button variant="secondary" size="sm" disabled={exporting} onClick={() => setConfirmAction('export-amounts')} icon={<LockKeyhole size={15} />}>Export with amounts</Button>}{realMode && run.chainRunId !== undefined && <Button variant="secondary" size="sm" href={`/verify?run=${run.chainRunId}`} icon={<ShieldCheck size={15} />}>Verify publicly</Button>}{run.status !== 'Approved' && <Button variant="secondary" size="sm" href={realMode && payrollContractAddress() ? explorerAddressUrl(payrollContractAddress()!) : undefined} icon={<ArrowUpRight size={15} />}>View on explorer</Button>}</div></div></section></div>{confirmAction && <ConfirmDialog title={confirmAction === 'cancel' ? 'Cancel this payroll run?' : confirmAction === 'export-amounts' ? 'Export with salaries?' : 'Reclaim unclaimed funds?'} message={confirmAction === 'cancel' ? 'This marks the run as Cancelled. Recipients will not be able to claim.' : confirmAction === 'export-amounts' ? 'The file will contain every recipient\u2019s salary in plain text. Amounts are decrypted in your browser and never uploaded. Store the file carefully and delete it when you no longer need it.' : 'This marks the run Expired and returns unclaimed tokens to the administrator.'} confirmLabel={confirmAction === 'cancel' ? 'Cancel run' : confirmAction === 'export-amounts' ? 'Decrypt and export' : 'Reclaim funds'} onConfirm={confirmAction === 'cancel' ? onCancel : confirmAction === 'export-amounts' ? () => { void runExport(true) } : onReclaim} onClose={() => setConfirmAction(null)} />}</>
}

function App() {
  const path = window.location.pathname
  if (path.startsWith('/app')) return <AppShell />
  if (path.startsWith('/docs')) return <DocsPage />
  if (path.startsWith('/workspace')) return WORKSPACE_ENABLED ? <WorkspacePage /> : <WorkspaceDisabled />
  if (path.startsWith('/verify')) return <VerifyPage />
  if (path.startsWith('/privacy')) return <PrivacyPage />
  if (path.startsWith('/terms')) return <TermsPage />
  return <LandingPage />
}

export default App