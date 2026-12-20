export type OrgRole = 'owner' | 'admin' | 'treasurer' | 'viewer'

export type Organization = {
  id: number
  name: string
  slug: string
  created_by: string
  created_at: string
  role?: OrgRole
}

export type OrgMember = {
  wallet_address: string
  email?: string | null
  role: OrgRole
  created_at: string
}

export type NotificationPreferences = {
  org_id: number
  wallet_address: string
  payroll_funded: boolean
  payment_claimed: boolean
  run_expired: boolean
  report_ready: boolean
  treasury_approval: boolean
  updated_at: string
}

export type WorkspaceNotification = {
  id: number
  org_id: number
  wallet_address: string
  type: string
  title: string
  body: string
  metadata: Record<string, unknown>
  read_at: string | null
  delivery_status?: 'in_app' | 'delivered' | 'failed'
  delivery_error?: string | null
  delivered_at?: string | null
  created_at: string
}

export type ComplianceReport = {
  id: number
  org_id: number
  title: string
  report_type: string
  period_start: string | null
  period_end: string | null
  status: string
  summary: Record<string, unknown>
  created_by: string
  created_at: string
}

export type TreasuryPolicy = {
  org_id: number
  require_funding_approval: boolean
  require_reclaim_approval: boolean
  required_approvals: number
  updated_by: string | null
  updated_at: string
}

export type TreasuryApproval = {
  id: number
  org_id: number
  action_type: 'fund_run' | 'reclaim_unclaimed'
  run_id: number
  requested_by: string
  status: 'pending' | 'approved' | 'rejected'
  required_approvals: number
  approvals: string[]
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
}

const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

async function apiRequest<T>(path: string, options: { method?: string; body?: unknown; token?: string } = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'content-type': 'application/json',
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const payload = await response.json().catch(() => ({})) as { error?: string } & T
  if (!response.ok) throw new Error(payload.error || `Request failed with status ${response.status}`)
  return payload
}

export async function requestNonce(address: string): Promise<{ nonce: string; message: string; expiresAt: string }> {
  return apiRequest(`/auth/nonce?address=${encodeURIComponent(address)}`)
}

export async function verifyWallet(address: string, signature: string): Promise<{ token: string; address: string; expiresAt: string }> {
  return apiRequest('/auth/verify', { method: 'POST', body: { address, signature } })
}

export async function logoutSession(token: string): Promise<void> {
  await apiRequest('/auth/logout', { method: 'POST', token })
}

export async function getSession(token: string): Promise<{ address: string }> {
  return apiRequest('/auth/me', { token })
}

export async function listOrganizations(token: string): Promise<Organization[]> {
  const data = await apiRequest<{ organizations: Organization[] }>('/orgs', { token })
  return data.organizations
}

export async function createOrganization(token: string, input: { name: string; slug?: string }): Promise<Organization> {
  return apiRequest('/orgs', { method: 'POST', token, body: input })
}

export async function getOrganization(token: string, orgId: number): Promise<{ organization: Organization; role: OrgRole; members: OrgMember[]; policy: TreasuryPolicy | null }> {
  return apiRequest(`/orgs/${orgId}`, { token })
}

export async function listMembers(token: string, orgId: number): Promise<OrgMember[]> {
  const data = await apiRequest<{ members: OrgMember[] }>(`/orgs/${orgId}/members`, { token })
  return data.members
}

export async function addMember(token: string, orgId: number, walletAddress: string, role: OrgRole, email?: string): Promise<OrgMember> {
  const data = await apiRequest<{ member: OrgMember }>(`/orgs/${orgId}/members`, { method: 'POST', token, body: { walletAddress, role, email: email?.trim() || undefined } })
  return data.member
}

export async function updateMemberRole(token: string, orgId: number, walletAddress: string, role: OrgRole): Promise<OrgMember> {
  const data = await apiRequest<{ member: OrgMember }>(`/orgs/${orgId}/members/${walletAddress}`, { method: 'PATCH', token, body: { role } })
  return data.member
}

export async function removeMember(token: string, orgId: number, walletAddress: string): Promise<void> {
  await apiRequest(`/orgs/${orgId}/members/${walletAddress}`, { method: 'DELETE', token })
}

export async function listNotifications(token: string, orgId: number): Promise<{ notifications: WorkspaceNotification[]; unread: number }> {
  return apiRequest(`/orgs/${orgId}/notifications`, { token })
}

export async function getNotificationPreferences(token: string, orgId: number): Promise<NotificationPreferences> {
  const data = await apiRequest<{ preferences: NotificationPreferences }>(`/orgs/${orgId}/notification-preferences`, { token })
  return data.preferences
}

export async function saveNotificationPreferences(token: string, orgId: number, preferences: Partial<Pick<NotificationPreferences, 'payroll_funded' | 'payment_claimed' | 'run_expired' | 'report_ready' | 'treasury_approval'>>): Promise<NotificationPreferences> {
  const body = {
    payrollFunded: preferences.payroll_funded,
    paymentClaimed: preferences.payment_claimed,
    runExpired: preferences.run_expired,
    reportReady: preferences.report_ready,
    treasuryApproval: preferences.treasury_approval,
  }
  const data = await apiRequest<{ preferences: NotificationPreferences }>(`/orgs/${orgId}/notification-preferences`, { method: 'PUT', token, body })
  return data.preferences
}

export async function markNotificationRead(token: string, orgId: number, notificationId: number): Promise<WorkspaceNotification> {
  const data = await apiRequest<{ notification: WorkspaceNotification }>(`/orgs/${orgId}/notifications/${notificationId}/read`, { method: 'PATCH', token })
  return data.notification
}

export async function sendTestNotification(token: string, orgId: number): Promise<WorkspaceNotification> {
  const data = await apiRequest<{ notification: WorkspaceNotification }>(`/orgs/${orgId}/notifications/test`, { method: 'POST', token })
  return data.notification
}

export async function listReports(token: string, orgId: number): Promise<ComplianceReport[]> {
  const data = await apiRequest<{ reports: ComplianceReport[] }>(`/orgs/${orgId}/reports`, { token })
  return data.reports
}

export async function createReport(token: string, orgId: number, input: {
  title: string
  reportType: string
  periodStart?: string | null
  periodEnd?: string | null
  summary?: Record<string, unknown>
}): Promise<ComplianceReport> {
  const data = await apiRequest<{ report: ComplianceReport }>(`/orgs/${orgId}/reports`, { method: 'POST', token, body: input })
  return data.report
}

export async function deleteReport(token: string, orgId: number, reportId: number): Promise<void> {
  await apiRequest(`/orgs/${orgId}/reports/${reportId}`, { method: 'DELETE', token })
}

export async function exportReportCsv(token: string, orgId: number, reportId: number): Promise<Blob> {
  const response = await fetch(`${API_BASE}/orgs/${orgId}/reports/${reportId}/export?format=csv`, {
    headers: { authorization: `Bearer ${token}` },
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(payload.error || `Export failed with status ${response.status}`)
  }
  return response.blob()
}

export type TreasuryApprovalCheck = {
  required: boolean
  approved: boolean
  status: 'not_required' | 'approved' | 'pending' | 'missing'
  approvalId: number | null
  pendingApprovalId: number | null
}

export async function checkTreasuryApproval(token: string, orgId: number, actionType: 'fund_run' | 'reclaim_unclaimed', runId: number): Promise<TreasuryApprovalCheck> {
  return apiRequest(`/orgs/${orgId}/treasury/approvals/check?actionType=${encodeURIComponent(actionType)}&runId=${runId}`, { token })
}

export async function getTreasuryPolicy(token: string, orgId: number): Promise<TreasuryPolicy> {
  const data = await apiRequest<{ policy: TreasuryPolicy }>(`/orgs/${orgId}/treasury/policy`, { token })
  return data.policy
}

export async function saveTreasuryPolicy(token: string, orgId: number, input: {
  requireFundingApproval: boolean
  requireReclaimApproval: boolean
  requiredApprovals: number
}): Promise<TreasuryPolicy> {
  const data = await apiRequest<{ policy: TreasuryPolicy }>(`/orgs/${orgId}/treasury/policy`, { method: 'PUT', token, body: input })
  return data.policy
}

export async function listTreasuryApprovals(token: string, orgId: number): Promise<TreasuryApproval[]> {
  const data = await apiRequest<{ approvals: TreasuryApproval[] }>(`/orgs/${orgId}/treasury/approvals`, { token })
  return data.approvals
}

export async function createTreasuryApproval(token: string, orgId: number, input: {
  actionType: 'fund_run' | 'reclaim_unclaimed'
  runId: number
  metadata?: Record<string, unknown>
}): Promise<TreasuryApproval> {
  const data = await apiRequest<{ approval: TreasuryApproval }>(`/orgs/${orgId}/treasury/approvals`, { method: 'POST', token, body: input })
  return data.approval
}

export async function approveTreasuryApproval(token: string, orgId: number, approvalId: number): Promise<TreasuryApproval> {
  const data = await apiRequest<{ approval: TreasuryApproval }>(`/orgs/${orgId}/treasury/approvals/${approvalId}/approve`, { method: 'POST', token })
  return data.approval
}

export async function rejectTreasuryApproval(token: string, orgId: number, approvalId: number): Promise<TreasuryApproval> {
  const data = await apiRequest<{ approval: TreasuryApproval }>(`/orgs/${orgId}/treasury/approvals/${approvalId}/reject`, { method: 'POST', token })
  return data.approval
}
