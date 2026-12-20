import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  CircleAlert,
  FileText,
  LoaderCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UsersRound,
  WalletCards,
  X,
} from 'lucide-react'
import WalletConnectModal from './WalletConnectModal'
import { shortAddress } from './lib/chain'
import { errorMessage } from './lib/display'
import { payrollContractAddress, readOnChainActivity, readOnChainRuns } from './lib/privatePayroll'
import {
  addMember,
  approveTreasuryApproval,
  createOrganization,
  createReport,
  createTreasuryApproval,
  deleteReport,
  exportReportCsv,
  getNotificationPreferences,
  getOrganization,
  getSession,
  getTreasuryPolicy,
  listMembers,
  listNotifications,
  listOrganizations,
  listReports,
  listTreasuryApprovals,
  logoutSession,
  markNotificationRead,
  rejectTreasuryApproval,
  removeMember,
  requestNonce,
  saveNotificationPreferences,
  saveTreasuryPolicy,
  sendTestNotification,
  updateMemberRole,
  verifyWallet,
  type ComplianceReport,
  type NotificationPreferences,
  type OrgMember,
  type OrgRole,
  type Organization,
  type TreasuryApproval,
  type TreasuryPolicy,
  type WorkspaceNotification,
} from './lib/backend'
import {
  connectBrowserWallet,
  disconnectBrowserWallet,
  createPayflowPublicClient,
  type WalletId,
} from './lib/wallet'
import type { Address, WalletClient } from 'viem'

type Tab = 'members' | 'notifications' | 'compliance' | 'treasury'
const TOKEN_KEY = 'payflow_workspace_token'

const tabs: Array<{ id: Tab; label: string }> = [
  { id: 'members', label: 'Members' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'compliance', label: 'Compliance' },
  { id: 'treasury', label: 'Treasury controls' },
]

const roleOptions: OrgRole[] = ['owner', 'admin', 'treasurer', 'viewer']

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

async function buildPublicSummary(): Promise<Record<string, unknown>> {
  const base = {
    network: 'bnbTestnet',
    chainId: 97,
    generatedAt: new Date().toISOString(),
  }
  const contractAddress = payrollContractAddress()
  if (!contractAddress) {
    return { ...base, note: 'No payroll contract configured in the frontend environment', runCount: 0, runs: [], activity: [] }
  }
  const publicClient = createPayflowPublicClient()
  const [runs, activity] = await Promise.all([
    readOnChainRuns(publicClient, contractAddress),
    readOnChainActivity(publicClient, contractAddress),
  ])
  return {
    ...base,
    contractAddress,
    runCount: runs.length,
    runs: runs.map((run) => ({
      runId: run.runId,
      status: run.status,
      recipientCount: run.recipientCount,
      claimedCount: run.claimedCount,
      createdAt: run.createdAt,
      claimDeadline: run.claimDeadline,
    })),
    activity: activity.map((item) => ({
      runId: item.runId,
      eventName: item.eventName,
      title: item.title,
      detail: item.detail,
      time: item.time,
      txHash: item.txHash,
    })),
  }
}

function WorkspacePage() {
  const [walletAddress, setWalletAddress] = useState<string | null>(null)
  const [walletClient, setWalletClient] = useState<WalletClient | null>(null)
  const [walletModalOpen, setWalletModalOpen] = useState(false)
  const [connectingId, setConnectingId] = useState<WalletId | null>(null)
  const [walletError, setWalletError] = useState<string | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [sessionAddress, setSessionAddress] = useState<string | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [orgs, setOrgs] = useState<Organization[]>([])
  const [selectedOrgId, setSelectedOrgId] = useState<number | null>(null)
  const [orgDetails, setOrgDetails] = useState<{ organization: Organization; role: OrgRole; members: OrgMember[]; policy: TreasuryPolicy | null } | null>(null)
  const [orgLoading, setOrgLoading] = useState(false)
  const [tab, setTab] = useState<Tab>('members')
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const [orgName, setOrgName] = useState('')
  const [orgSlug, setOrgSlug] = useState('')
  const [memberAddress, setMemberAddress] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [memberRole, setMemberRole] = useState<OrgRole>('viewer')
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([])
  const [unread, setUnread] = useState(0)
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null)
  const [reports, setReports] = useState<ComplianceReport[]>([])
  const [reportTitle, setReportTitle] = useState('')
  const [reportType, setReportType] = useState('payroll_summary')
  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')
  const [policy, setPolicy] = useState<TreasuryPolicy | null>(null)
  const [approvals, setApprovals] = useState<TreasuryApproval[]>([])
  const [approvalAction, setApprovalAction] = useState<'fund_run' | 'reclaim_unclaimed'>('fund_run')
  const [approvalRunId, setApprovalRunId] = useState('')
  const [approvalNote, setApprovalNote] = useState('')

  const resetFeedback = () => {
    setActionError(null)
    setActionSuccess(null)
  }

  const loadOrganizations = async (sessionToken: string, preferOrgId?: number) => {
    const list = await listOrganizations(sessionToken)
    setOrgs(list)
    if (list.length === 0) {
      setSelectedOrgId(null)
      return
    }
    const savedOrgId = Number.parseInt(window.localStorage.getItem('payflow_workspace_org') ?? '', 10)
    const nextId = preferOrgId
      ?? (selectedOrgId && list.some((org) => org.id === selectedOrgId) ? selectedOrgId : undefined)
      ?? (list.some((org) => org.id === savedOrgId) ? savedOrgId : list[0].id)
    setSelectedOrgId(nextId)
    window.localStorage.setItem('payflow_workspace_org', String(nextId))
  }

  useEffect(() => {
    const saved = window.localStorage.getItem(TOKEN_KEY)
    if (!saved) return
    getSession(saved)
      .then(async ({ address }) => {
        setToken(saved)
        setSessionAddress(address)
        await loadOrganizations(saved)
      })
      .catch(() => window.localStorage.removeItem(TOKEN_KEY))
  }, [])

  useEffect(() => {
    if (!token || !selectedOrgId) {
      setOrgDetails(null)
      return
    }
    let cancelled = false
    setOrgLoading(true)
    getOrganization(token, selectedOrgId)
      .then((details) => {
        if (!cancelled) {
          setOrgDetails(details)
          setPolicy(details.policy)
        }
      })
      .catch((error) => {
        if (!cancelled) setActionError(errorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setOrgLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token, selectedOrgId, refreshKey])

  useEffect(() => {
    if (!token || !selectedOrgId) return
    let cancelled = false
    if (tab === 'notifications') {
      Promise.all([listNotifications(token, selectedOrgId), getNotificationPreferences(token, selectedOrgId)])
        .then(([list, prefs]) => {
          if (cancelled) return
          setNotifications(list.notifications)
          setUnread(list.unread)
          setPreferences(prefs)
        })
        .catch((error) => {
          if (!cancelled) setActionError(errorMessage(error))
        })
    } else if (tab === 'compliance') {
      listReports(token, selectedOrgId)
        .then((list) => {
          if (!cancelled) setReports(list)
        })
        .catch((error) => {
          if (!cancelled) setActionError(errorMessage(error))
        })
    } else if (tab === 'treasury') {
      Promise.all([getTreasuryPolicy(token, selectedOrgId), listTreasuryApprovals(token, selectedOrgId)])
        .then(([nextPolicy, list]) => {
          if (cancelled) return
          setPolicy(nextPolicy)
          setApprovals(list)
        })
        .catch((error) => {
          if (!cancelled) setActionError(errorMessage(error))
        })
    } else if (tab === 'members') {
      listMembers(token, selectedOrgId)
        .then((members) => {
          if (cancelled) return
          setOrgDetails((current) => current ? { ...current, members } : current)
        })
        .catch((error) => {
          if (!cancelled) setActionError(errorMessage(error))
        })
    }
    return () => {
      cancelled = true
    }
  }, [token, selectedOrgId, tab, refreshKey])

  const connectWallet = async (walletId?: WalletId) => {
    if (!walletId) {
      setWalletError(null)
      setWalletModalOpen(true)
      return
    }
    setWalletError(null)
    setConnectingId(walletId)
    try {
      const connection = await connectBrowserWallet(walletId)
      if (!connection.address || !connection.walletClient) throw new Error('No wallet account was authorized')
      setWalletAddress(connection.address)
      setWalletClient(connection.walletClient)
      setWalletModalOpen(false)
    } catch (error) {
      setWalletError(errorMessage(error))
    } finally {
      setConnectingId(null)
    }
  }

  const signIn = async () => {
    if (!walletAddress || !walletClient) return
    setAuthBusy(true)
    setAuthError(null)
    try {
      const { message } = await requestNonce(walletAddress)
      const signature = await walletClient.signMessage({ account: walletAddress as Address, message })
      const session = await verifyWallet(walletAddress, signature)
      window.localStorage.setItem(TOKEN_KEY, session.token)
      setToken(session.token)
      setSessionAddress(session.address)
      await loadOrganizations(session.token)
    } catch (error) {
      setAuthError(errorMessage(error))
    } finally {
      setAuthBusy(false)
    }
  }

  const signOut = async () => {
    if (token) {
      try {
        await logoutSession(token)
      } catch {}
    }
    window.localStorage.removeItem(TOKEN_KEY)
    window.localStorage.removeItem('payflow_workspace_org')
    await disconnectBrowserWallet()
    setToken(null)
    setSessionAddress(null)
    setWalletAddress(null)
    setWalletClient(null)
    setOrgs([])
    setSelectedOrgId(null)
    setOrgDetails(null)
    setNotifications([])
    setReports([])
    setApprovals([])
  }

  const createOrg = async (event: FormEvent) => {
    event.preventDefault()
    if (!token) return
    resetFeedback()
    setActionBusy('create-org')
    try {
      const org = await createOrganization(token, { name: orgName.trim(), slug: orgSlug.trim() || undefined })
      setOrgName('')
      setOrgSlug('')
      await loadOrganizations(token, org.id)
      setActionSuccess(`Workspace "${org.name}" created.`)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const addOrgMember = async (event: FormEvent) => {
    event.preventDefault()
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy('add-member')
    try {
      await addMember(token, selectedOrgId, memberAddress.trim(), memberRole, memberEmail.trim() || undefined)
      setMemberAddress('')
      setMemberEmail('')
      setActionSuccess('Member added to the workspace.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const changeRole = async (member: OrgMember, role: OrgRole) => {
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy(`role-${member.wallet_address}`)
    try {
      await updateMemberRole(token, selectedOrgId, member.wallet_address, role)
      setActionSuccess('Member role updated.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const removeOrgMember = async (member: OrgMember) => {
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy(`remove-${member.wallet_address}`)
    try {
      await removeMember(token, selectedOrgId, member.wallet_address)
      setActionSuccess('Member removed.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const savePrefs = async (event: FormEvent) => {
    event.preventDefault()
    if (!token || !selectedOrgId || !preferences) return
    resetFeedback()
    setActionBusy('save-prefs')
    try {
      const updated = await saveNotificationPreferences(token, selectedOrgId, preferences)
      setPreferences(updated)
      setActionSuccess('Notification preferences saved.')
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const sendTest = async () => {
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy('test-notification')
    try {
      await sendTestNotification(token, selectedOrgId)
      setActionSuccess('Test notification sent.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const markRead = async (notification: WorkspaceNotification) => {
    if (!token || !selectedOrgId) return
    try {
      await markNotificationRead(token, selectedOrgId, notification.id)
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    }
  }

  const createComplianceReport = async (event: FormEvent) => {
    event.preventDefault()
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy('create-report')
    try {
      const summary = await buildPublicSummary()
      await createReport(token, selectedOrgId, {
        title: reportTitle.trim(),
        reportType,
        periodStart: periodStart || null,
        periodEnd: periodEnd || null,
        summary,
      })
      setReportTitle('')
      setPeriodStart('')
      setPeriodEnd('')
      setActionSuccess('Compliance report generated from public metadata.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const downloadReportCsv = async (report: ComplianceReport) => {
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy(`export-${report.id}`)
    try {
      const blob = await exportReportCsv(token, selectedOrgId, report.id)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `compliance-report-${report.id}.csv`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      setActionSuccess('Report CSV exported.')
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const deleteComplianceReport = async (report: ComplianceReport) => {
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy(`delete-report-${report.id}`)
    try {
      await deleteReport(token, selectedOrgId, report.id)
      setActionSuccess('Report deleted.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const savePolicy = async (event: FormEvent) => {
    event.preventDefault()
    if (!token || !selectedOrgId || !policy) return
    resetFeedback()
    setActionBusy('save-policy')
    try {
      const updated = await saveTreasuryPolicy(token, selectedOrgId, {
        requireFundingApproval: policy.require_funding_approval,
        requireReclaimApproval: policy.require_reclaim_approval,
        requiredApprovals: Number(policy.required_approvals),
      })
      setPolicy(updated)
      setActionSuccess('Treasury policy saved.')
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const requestApproval = async (event: FormEvent) => {
    event.preventDefault()
    if (!token || !selectedOrgId) return
    resetFeedback()
    const runId = Number.parseInt(approvalRunId, 10)
    if (!Number.isInteger(runId) || runId < 0) {
      setActionError('Run ID must be a non-negative integer')
      return
    }
    setActionBusy('request-approval')
    try {
      await createTreasuryApproval(token, selectedOrgId, {
        actionType: approvalAction,
        runId,
        metadata: approvalNote.trim() ? { note: approvalNote.trim() } : {},
      })
      setApprovalRunId('')
      setApprovalNote('')
      setActionSuccess('Treasury approval request created.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const resolveApproval = async (approval: TreasuryApproval, decision: 'approve' | 'reject') => {
    if (!token || !selectedOrgId) return
    resetFeedback()
    setActionBusy(`${decision}-${approval.id}`)
    try {
      if (decision === 'approve') await approveTreasuryApproval(token, selectedOrgId, approval.id)
      else await rejectTreasuryApproval(token, selectedOrgId, approval.id)
      setActionSuccess(decision === 'approve' ? 'Approval recorded.' : 'Request rejected.')
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setActionError(errorMessage(error))
    } finally {
      setActionBusy(null)
    }
  }

  const currentRole = orgDetails?.role ?? 'viewer'
  const canManage = currentRole === 'owner' || currentRole === 'admin'
  const canApprove = canManage || currentRole === 'treasurer'

  return (
    <div className="lp-page ws-page">
      <header className="lp-header">
        <div className="lp-header-inner">
          <a className="lp-brand" href="/" aria-label="PayFlow Private home">
            <span className="lp-brand-mark" aria-hidden="true"><span /></span>
            <span className="lp-brand-name">PayFlow <em>Private</em></span>
          </a>
          <nav className="lp-nav">
            <a href="/">Home</a>
            <a href="/docs">Docs</a>
            <a href="/app">Dashboard</a>
            <a href="/workspace" className="dp-nav-active">Workspace</a>
          </nav>
          <div className="lp-header-actions">
            <a className="lp-header-link" href="/app">Open app <ArrowUpRight size={14} /></a>
            {token ? <button className="lp-btn lp-btn-outline lp-btn-small" onClick={() => { void signOut() }}><LogOut size={14} /> Sign out</button> : <button className="lp-btn lp-btn-accent lp-btn-small" onClick={() => { void connectWallet() }}><WalletCards size={14} /> Connect wallet</button>}
          </div>
        </div>
      </header>

      <main className="ws-main">
        <section className="ws-hero">
          <div>
            <span className="dp-kicker">Roadmap workspace</span>
            <h1>Organizations, notifications, compliance, and treasury controls.</h1>
            <p>Manage team access and public-metadata workflows alongside the confidential payroll contract. No plaintext payroll amounts are stored in this workspace.</p>
          </div>
          <div className="ws-wallet-card">
            <span className="ws-wallet-label">Workspace wallet</span>
            {walletAddress ? (
              <>
                <div className="ws-wallet-address"><span className="lp-live-dot" /><span className="mono">{shortAddress(walletAddress)}</span></div>
                {!token && <button className="lp-btn lp-btn-accent" disabled={authBusy} onClick={() => { void signIn() }}>{authBusy ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} {authBusy ? 'Signing in…' : 'Sign in with wallet'}</button>}
                {token && <span className="ws-signed-in"><CheckCircle2 size={14} /> Signed in as <span className="mono">{sessionAddress ? shortAddress(sessionAddress) : shortAddress(walletAddress)}</span></span>}
              </>
            ) : (
              <button className="lp-btn lp-btn-accent" onClick={() => { void connectWallet() }}><WalletCards size={15} /> Connect wallet</button>
            )}
            {walletError && <div className="form-error">{walletError}</div>}
            {authError && <div className="form-error">{authError}</div>}
          </div>
        </section>

        {!token ? (
          <section className="ws-auth-card">
            <span className="dp-card-icon"><ShieldCheck size={19} /></span>
            <h2>Sign in with your wallet</h2>
            <p>Connect a browser wallet and sign a message to open your team workspace. Sessions are stored in Postgres and scoped to your wallet address.</p>
            <div className="ws-auth-actions">
              {walletAddress ? <button className="lp-btn lp-btn-accent" disabled={authBusy} onClick={() => { void signIn() }}>{authBusy ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} {authBusy ? 'Signing in…' : 'Sign in with wallet'}</button> : <button className="lp-btn lp-btn-accent" onClick={() => { void connectWallet() }}><WalletCards size={15} /> Connect wallet</button>}
            </div>
            <small className="ws-backend-note">Requires the Postgres-backed workspace API. Run <code>npm run db:migrate</code> and <code>npm run server:dev</code> locally.</small>
          </section>
        ) : (
          <>
            <section className="ws-org-bar">
              <div className="ws-org-select">
                <label htmlFor="ws-org-select">Organization</label>
                <select id="ws-org-select" value={selectedOrgId ?? ''} onChange={(event) => { const nextId = Number(event.target.value); setSelectedOrgId(nextId); window.localStorage.setItem('payflow_workspace_org', String(nextId)); resetFeedback() }}>
                  {orgs.length === 0 && <option value="">No organizations yet</option>}
                  {orgs.map((org) => <option key={org.id} value={org.id}>{org.name} ({org.role})</option>)}
                </select>
              </div>
              <form className="ws-create-org" onSubmit={(event) => { void createOrg(event) }}>
                <div className="ws-field"><label htmlFor="ws-org-name">New organization</label><input id="ws-org-name" value={orgName} onChange={(event) => setOrgName(event.target.value)} placeholder="Northstar Labs" required /></div>
                <div className="ws-field ws-field-slug"><label htmlFor="ws-org-slug">Slug (optional)</label><input id="ws-org-slug" value={orgSlug} onChange={(event) => setOrgSlug(event.target.value)} placeholder="northstar-labs" /></div>
                <button className="lp-btn lp-btn-secondary" type="submit" disabled={actionBusy === 'create-org'}>{actionBusy === 'create-org' ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />} Create</button>
              </form>
            </section>

            {actionError && <div className="ws-feedback ws-feedback-error"><CircleAlert size={16} /> {actionError}</div>}
            {actionSuccess && <div className="ws-feedback ws-feedback-success"><CheckCircle2 size={16} /> {actionSuccess}</div>}

            {!selectedOrgId ? (
              <div className="ws-empty"><UsersRound size={22} /><b>Create your first organization</b><p>Workspaces group members, notification preferences, compliance reports, and treasury approval policies.</p></div>
            ) : (
              <>
                <div className="ws-tabs" role="tablist">
                  {tabs.map((item) => (
                    <button key={item.id} role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'ws-tab ws-tab-active' : 'ws-tab'} onClick={() => { setTab(item.id); resetFeedback() }}>
                      {item.id === 'members' && <UsersRound size={15} />}
                      {item.id === 'notifications' && <Bell size={15} />}
                      {item.id === 'compliance' && <FileText size={15} />}
                      {item.id === 'treasury' && <ShieldCheck size={15} />}
                      {item.label}
                      {item.id === 'notifications' && unread > 0 && <span className="ws-tab-count">{unread}</span>}
                    </button>
                  ))}
                </div>

                <section className="ws-panel">
                  {tab === 'members' && (
                    <div className="ws-panel-grid">
                      <div className="ws-panel-main">
                        <div className="ws-panel-head"><div><h2>Members</h2><p>Roles control workspace administration, compliance reports, and treasury approvals.</p></div>{orgLoading && <LoaderCircle className="spin" size={17} />}</div>
                        <div className="ws-table-wrap">
                          <table className="ws-table">
                            <thead><tr><th>Wallet</th><th>Role</th><th>Joined</th><th /></tr></thead>
                            <tbody>
                              {(orgDetails?.members ?? []).map((member) => (
                                <tr key={member.wallet_address}>
                                  <td><span className="mono">{shortAddress(member.wallet_address)}</span>{member.email && <small className="ws-member-email">{member.email}</small>}</td>
                                  <td>
                                    <select value={member.role} disabled={!canManage || actionBusy === `role-${member.wallet_address}`} onChange={(event) => { void changeRole(member, event.target.value as OrgRole) }}>
                                      {roleOptions.map((role) => <option key={role} value={role}>{role}</option>)}
                                    </select>
                                  </td>
                                  <td>{formatDateTime(member.created_at)}</td>
                                  <td>{canManage && <button className="ws-icon-button" disabled={actionBusy === `remove-${member.wallet_address}`} onClick={() => { void removeOrgMember(member) }} aria-label="Remove member"><X size={15} /></button>}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <form className="ws-form-card" onSubmit={(event) => { void addOrgMember(event) }}>
                        <h3>Add member</h3>
                        <div className="ws-field"><label htmlFor="ws-member-address">Wallet address</label><input id="ws-member-address" value={memberAddress} onChange={(event) => setMemberAddress(event.target.value)} placeholder="0x..." disabled={!canManage} required /></div>
                        <div className="ws-field"><label htmlFor="ws-member-email">Email (optional, for notifications)</label><input id="ws-member-email" type="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="member@team.xyz" disabled={!canManage} /></div>
                        <div className="ws-field"><label htmlFor="ws-member-role">Role</label><select id="ws-member-role" value={memberRole} onChange={(event) => setMemberRole(event.target.value as OrgRole)} disabled={!canManage}>{roleOptions.map((role) => <option key={role} value={role}>{role}</option>)}</select></div>
                        <button className="lp-btn lp-btn-accent" type="submit" disabled={!canManage || actionBusy === 'add-member'}>{actionBusy === 'add-member' ? <LoaderCircle className="spin" size={15} /> : <UsersRound size={15} />} Add member</button>
                        {!canManage && <small>Only owners and admins can add members.</small>}
                      </form>
                    </div>
                  )}

                  {tab === 'notifications' && (
                    <div className="ws-panel-grid">
                      <div className="ws-panel-main">
                        <div className="ws-panel-head"><div><h2>Notifications</h2><p>Workspace events targeted to your wallet. Preferences are per organization.</p></div><button className="lp-btn lp-btn-secondary lp-btn-small" onClick={() => { void sendTest() }} disabled={actionBusy === 'test-notification'}><RefreshCw size={14} /> Send test</button></div>
                        <div className="ws-list">
                          {notifications.length === 0 && <div className="ws-empty ws-empty-small"><Bell size={20} /><b>No notifications yet</b><p>Report and treasury events will appear here.</p></div>}
                          {notifications.map((notification) => (
                            <article className={`ws-list-item ${notification.read_at ? '' : 'ws-list-unread'}`} key={notification.id}>
                              <span className="ws-list-icon"><Bell size={15} /></span>
                              <div>                                <b>{notification.title}</b><p>{notification.body}</p><small>{formatDateTime(notification.created_at)} · {notification.type} · delivery: {notification.delivery_status ?? 'in_app'}</small></div>
                              {!notification.read_at && <button className="lp-btn lp-btn-ghost lp-btn-small" onClick={() => { void markRead(notification) }}>Mark read</button>}
                            </article>
                          ))}
                        </div>
                      </div>
                      {preferences && (
                        <form className="ws-form-card" onSubmit={(event) => { void savePrefs(event) }}>
                          <h3>Preferences</h3>
                          {([
                            ['payroll_funded', 'Payroll funded'],
                            ['payment_claimed', 'Payment claimed'],
                            ['run_expired', 'Run expired'],
                            ['report_ready', 'Report ready'],
                            ['treasury_approval', 'Treasury approvals'],
                          ] as Array<[keyof NotificationPreferences, string]>).map(([key, label]) => (
                            <label className="ws-check" key={String(key)}>
                              <input type="checkbox" checked={Boolean(preferences[key])} onChange={(event) => setPreferences({ ...preferences, [key]: event.target.checked })} />
                              <span>{label}</span>
                            </label>
                          ))}
                          <button className="lp-btn lp-btn-accent" type="submit" disabled={actionBusy === 'save-prefs'}>{actionBusy === 'save-prefs' ? <LoaderCircle className="spin" size={15} /> : <CheckCircle2 size={15} />} Save preferences</button>
                        </form>
                      )}
                    </div>
                  )}

                  {tab === 'compliance' && (
                    <div className="ws-panel-grid">
                      <div className="ws-panel-main">
                        <div className="ws-panel-head"><div><h2>Compliance reports</h2><p>Reports contain public run metadata, statuses, counts, events, and transaction hashes only.</p></div></div>
                        <div className="ws-list">
                          {reports.length === 0 && <div className="ws-empty ws-empty-small"><FileText size={20} /><b>No reports yet</b><p>Generate a report from public onchain metadata.</p></div>}
                          {reports.map((report) => (
                            <article className="ws-list-item" key={report.id}>
                              <span className="ws-list-icon"><FileText size={15} /></span>
                              <div>
                                <b>{report.title}</b>
                                <p>{report.report_type} · {report.status} · {report.period_start || 'no start'} → {report.period_end || 'no end'}</p>
                                <small>Created by <span className="mono">{shortAddress(report.created_by)}</span> · {formatDateTime(report.created_at)}</small>
                                <details className="ws-details"><summary>Public summary</summary><pre>{JSON.stringify(report.summary, null, 2)}</pre></details>
                                <div className="ws-list-actions ws-report-actions">
                                  <button className="lp-btn lp-btn-secondary lp-btn-small" disabled={actionBusy === `export-${report.id}`} onClick={() => { void downloadReportCsv(report) }}>{actionBusy === `export-${report.id}` ? <LoaderCircle className="spin" size={14} /> : <ArrowRight size={14} />} Download CSV</button>
                                  {(canManage || currentRole === 'treasurer') && <button className="lp-btn lp-btn-ghost lp-btn-small" disabled={actionBusy === `delete-report-${report.id}`} onClick={() => { void deleteComplianceReport(report) }}>Delete</button>}
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>
                      </div>
                      <form className="ws-form-card" onSubmit={(event) => { void createComplianceReport(event) }}>
                        <h3>Generate report</h3>
                        <div className="ws-field"><label htmlFor="ws-report-title">Title</label><input id="ws-report-title" value={reportTitle} onChange={(event) => setReportTitle(event.target.value)} placeholder="Q1 payroll compliance" required /></div>
                        <div className="ws-field"><label htmlFor="ws-report-type">Type</label><select id="ws-report-type" value={reportType} onChange={(event) => setReportType(event.target.value)}><option value="payroll_summary">Payroll summary</option><option value="funding_audit">Funding audit</option><option value="claim_audit">Claim audit</option></select></div>
                        <div className="ws-field-row">
                          <div className="ws-field"><label htmlFor="ws-period-start">Period start</label><input id="ws-period-start" type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} /></div>
                          <div className="ws-field"><label htmlFor="ws-period-end">Period end</label><input id="ws-period-end" type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} /></div>
                        </div>
                        <button className="lp-btn lp-btn-accent" type="submit" disabled={actionBusy === 'create-report' || (!canManage && currentRole !== 'treasurer')}>{actionBusy === 'create-report' ? <LoaderCircle className="spin" size={15} /> : <FileText size={15} />} Generate from public metadata</button>
                        <small>Uses the configured payroll contract for public runs/events; plaintext amounts are never included.</small>
                      </form>
                    </div>
                  )}

                  {tab === 'treasury' && (
                    <div className="ws-panel-grid">
                      <div className="ws-panel-main">
                        <div className="ws-panel-head"><div><h2>Treasury approvals</h2><p>Policy-driven approval requests for funding and reclaim actions.</p></div></div>
                        <div className="ws-list">
                          {approvals.length === 0 && <div className="ws-empty ws-empty-small"><ShieldCheck size={20} /><b>No approval requests</b><p>Create a request for a run to start the workflow.</p></div>}
                          {approvals.map((approval) => {
                            const alreadyApproved = approval.approvals?.includes(sessionAddress ?? '')
                            return (
                              <article className="ws-list-item" key={approval.id}>
                                <span className="ws-list-icon"><ShieldCheck size={15} /></span>
                                <div>
                                  <b>{approval.action_type === 'fund_run' ? 'Fund run' : 'Reclaim unclaimed'} · Run #{approval.run_id}</b>
                                  <p>Status: {approval.status} · {approval.approvals?.length ?? 0}/{approval.required_approvals} approvals</p>
                                  <small>Requested by <span className="mono">{shortAddress(approval.requested_by)}</span> · {formatDateTime(approval.created_at)}</small>
                                </div>
                                {approval.status === 'pending' && canApprove && (
                                  <div className="ws-list-actions">
                                    <button className="lp-btn lp-btn-secondary lp-btn-small" disabled={alreadyApproved || actionBusy === `approve-${approval.id}`} onClick={() => { void resolveApproval(approval, 'approve') }}>Approve</button>
                                    <button className="lp-btn lp-btn-ghost lp-btn-small" disabled={actionBusy === `reject-${approval.id}`} onClick={() => { void resolveApproval(approval, 'reject') }}>Reject</button>
                                  </div>
                                )}
                              </article>
                            )
                          })}
                        </div>
                      </div>
                      <div className="ws-side-forms">
                        <form className="ws-form-card" onSubmit={(event) => { void savePolicy(event) }}>
                          <h3>Approval policy</h3>
                          {policy ? (
                            <>
                              <label className="ws-check"><input type="checkbox" checked={policy.require_funding_approval} onChange={(event) => setPolicy({ ...policy, require_funding_approval: event.target.checked })} /><span>Require approval before funding</span></label>
                              <label className="ws-check"><input type="checkbox" checked={policy.require_reclaim_approval} onChange={(event) => setPolicy({ ...policy, require_reclaim_approval: event.target.checked })} /><span>Require approval before reclaim</span></label>
                              <div className="ws-field"><label htmlFor="ws-required-approvals">Required approvals (1–5)</label><input id="ws-required-approvals" type="number" min={1} max={5} value={policy.required_approvals} onChange={(event) => setPolicy({ ...policy, required_approvals: Number(event.target.value) })} /></div>
                              <button className="lp-btn lp-btn-accent" type="submit" disabled={!canApprove || actionBusy === 'save-policy'}>{actionBusy === 'save-policy' ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} Save policy</button>
                            </>
                          ) : <p>Loading policy…</p>}
                        </form>
                        <form className="ws-form-card" onSubmit={(event) => { void requestApproval(event) }}>
                          <h3>Request approval</h3>
                          <div className="ws-field"><label htmlFor="ws-approval-action">Action</label><select id="ws-approval-action" value={approvalAction} onChange={(event) => setApprovalAction(event.target.value as 'fund_run' | 'reclaim_unclaimed')}><option value="fund_run">Fund run</option><option value="reclaim_unclaimed">Reclaim unclaimed</option></select></div>
                          <div className="ws-field"><label htmlFor="ws-approval-run">Run ID</label><input id="ws-approval-run" type="number" min={0} value={approvalRunId} onChange={(event) => setApprovalRunId(event.target.value)} placeholder="0" required /></div>
                          <div className="ws-field"><label htmlFor="ws-approval-note">Public note (optional)</label><input id="ws-approval-note" value={approvalNote} onChange={(event) => setApprovalNote(event.target.value)} placeholder="Treasury rebalance" /></div>
                          <button className="lp-btn lp-btn-accent" type="submit" disabled={actionBusy === 'request-approval'}>{actionBusy === 'request-approval' ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} Request approval</button>
                        </form>
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-brand"><a className="lp-brand" href="/"><span className="lp-brand-mark" aria-hidden="true"><span /></span><span className="lp-brand-name">PayFlow <em>Private</em></span></a><p>Private payroll for onchain teams.</p></div>
          <div className="lp-footer-links"><a href="/app">Dashboard</a><a href="/docs">Documentation</a><a href="/docs#security-and-limits">Security</a></div>
          <div className="lp-footer-meta"><span><span className="lp-live-dot" /> BNB testnet</span><span>Workspace API · Postgres</span></div>
        </div>
      </footer>

      {walletModalOpen && <WalletConnectModal connectingId={connectingId} error={walletError} onClose={() => { if (!connectingId) { setWalletModalOpen(false); setWalletError(null) } }} onSelect={(walletId) => { void connectWallet(walletId) }} onDemo={() => { setWalletModalOpen(false); setWalletError('Workspace sign-in requires a wallet connection.') }} allowDemo={false} />}
    </div>
  )
}

export default WorkspacePage
