import 'dotenv/config'
import express, { type NextFunction, type Request, type Response } from 'express'
import cors from 'cors'
import { query, withTransaction } from './db.js'
import {
  cleanupExpiredAuth,
  createNonce,
  deleteSession,
  getBearerToken,
  isValidAddress,
  normalizeAddress,
  requireAuth,
  verifySignIn,
  type AuthedRequest,
} from './auth.js'
import { recordDelivery } from './notifications.js'
import { rateLimit } from './rateLimit.js'
import { hasSensitiveKeys, isNonEmptyString, parseId, slugify } from './validation.js'

const app = express()
const port = Number(process.env.PORT || 8787)
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
  : true

if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  if (process.env.NODE_ENV === 'production') res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  next()
})
app.use(cors({ origin: allowedOrigins }))
app.use(express.json({ limit: '250kb' }))
app.use('/api', rateLimit({ windowMs: 60_000, max: 300, prefix: 'api' }))
app.use('/api/auth', rateLimit({ windowMs: 15 * 60_000, max: 40, prefix: 'auth' }))

type Role = 'owner' | 'admin' | 'treasurer' | 'viewer'
const ROLES: Role[] = ['owner', 'admin', 'treasurer', 'viewer']

const notificationPrefColumns: Record<string, string> = {
  payroll_funded: 'payroll_funded',
  payment_claimed: 'payment_claimed',
  run_expired: 'run_expired',
  report_ready: 'report_ready',
  treasury_approval: 'treasury_approval',
}

type Handler = (req: AuthedRequest, res: Response) => Promise<unknown> | unknown
const asyncHandler = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve(fn(req as AuthedRequest, res)).catch(next)
}

function canManage(role: Role): boolean {
  return role === 'owner' || role === 'admin'
}

function canApprove(role: Role): boolean {
  return role === 'owner' || role === 'admin' || role === 'treasurer'
}

async function getMembership(orgId: number, wallet: string): Promise<Role | null> {
  const result = await query<{ role: Role }>(
    'SELECT role FROM organization_members WHERE org_id = $1 AND wallet_address = $2',
    [orgId, wallet],
  )
  return result.rows[0]?.role ?? null
}

async function ensureOrgMember(orgId: number, wallet: string): Promise<Role | null> {
  return getMembership(orgId, wallet)
}

async function ensureDefaultPreferences(orgId: number, wallet: string): Promise<void> {
  await query(
    `INSERT INTO notification_preferences (org_id, wallet_address)
     VALUES ($1, $2)
     ON CONFLICT (org_id, wallet_address) DO NOTHING`,
    [orgId, wallet],
  )
}

async function notifyOrg(orgId: number, type: string, title: string, body: string, metadata: Record<string, unknown> = {}): Promise<void> {
  if (hasSensitiveKeys(metadata)) throw new Error('Notification metadata must not contain sensitive payroll values')
  const members = await query<{ wallet_address: string }>(
    'SELECT wallet_address FROM organization_members WHERE org_id = $1',
    [orgId],
  )
  const prefColumn = notificationPrefColumns[type]
  for (const member of members.rows) {
    if (prefColumn) {
      const prefResult = await query<Record<string, boolean>>(
        'SELECT payroll_funded, payment_claimed, run_expired, report_ready, treasury_approval FROM notification_preferences WHERE org_id = $1 AND wallet_address = $2',
        [orgId, member.wallet_address],
      )
      const prefs = prefResult.rows[0]
      if (prefs && prefs[prefColumn] === false) continue
    }
    const inserted = await query<{ id: number }>(
      'INSERT INTO notifications (org_id, wallet_address, type, title, body, metadata) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
      [orgId, member.wallet_address, type, title, body, JSON.stringify(metadata)],
    )
    await recordDelivery({ orgId, notificationId: inserted.rows[0].id, wallet: member.wallet_address, type, title, body, metadata })
  }
}

async function notifyWallet(orgId: number, wallet: string, type: string, title: string, body: string, metadata: Record<string, unknown> = {}): Promise<void> {
  if (hasSensitiveKeys(metadata)) throw new Error('Notification metadata must not contain sensitive payroll values')
  const normalized = normalizeAddress(wallet)
  const inserted = await query<{ id: number }>(
    'INSERT INTO notifications (org_id, wallet_address, type, title, body, metadata) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [orgId, normalized, type, title, body, JSON.stringify(metadata)],
  )
  await recordDelivery({ orgId, notificationId: inserted.rows[0].id, wallet: normalized, type, title, body, metadata })
}

app.get('/api/health', asyncHandler(async (_req, res) => {
  await query('SELECT 1')
  res.json({ ok: true, db: 'up', uptime: process.uptime(), timestamp: new Date().toISOString() })
}))

// Auth
app.get('/api/auth/nonce', asyncHandler(async (req, res) => {
  const address = typeof req.query.address === 'string' ? req.query.address : ''
  if (!isValidAddress(address)) {
    res.status(400).json({ error: 'A valid wallet address is required' })
    return
  }
  res.json(await createNonce(address))
}))

app.post('/api/auth/verify', asyncHandler(async (req, res) => {
  const { address, signature } = req.body as { address?: string; signature?: string }
  if (!isNonEmptyString(address) || !isNonEmptyString(signature)) {
    res.status(400).json({ error: 'address and signature are required' })
    return
  }
  try {
    res.json(await verifySignIn(address, signature))
  } catch (error) {
    res.status(401).json({ error: error instanceof Error ? error.message : 'Wallet verification failed' })
  }
}))

app.post('/api/auth/logout', requireAuth, asyncHandler(async (req, res) => {
  const token = getBearerToken(req)
  if (token) await deleteSession(token)
  res.json({ ok: true })
}))

app.get('/api/auth/me', requireAuth, asyncHandler(async (req, res) => {
  res.json({ address: req.walletAddress })
}))

// Organizations
app.post('/api/orgs', requireAuth, asyncHandler(async (req, res) => {
  const wallet = req.walletAddress!
  const { name, slug } = req.body as { name?: string; slug?: string }
  if (!isNonEmptyString(name, 2, 80)) {
    res.status(400).json({ error: 'Organization name must be between 2 and 80 characters' })
    return
  }
  const finalSlug = isNonEmptyString(slug, 2, 60) ? slugify(slug) : slugify(name)
  try {
    const org = await withTransaction(async (client) => {
      const inserted = await client.query<{ id: number; name: string; slug: string; created_by: string; created_at: string }>(
        'INSERT INTO organizations (name, slug, created_by) VALUES ($1, $2, $3) RETURNING *',
        [name.trim(), finalSlug, wallet],
      )
      const created = inserted.rows[0]
      await client.query(
        'INSERT INTO organization_members (org_id, wallet_address, role) VALUES ($1, $2, $3)',
        [created.id, wallet, 'owner'],
      )
      await client.query(
        'INSERT INTO notification_preferences (org_id, wallet_address) VALUES ($1, $2)',
        [created.id, wallet],
      )
      await client.query(
        'INSERT INTO treasury_policies (org_id, updated_by) VALUES ($1, $2)',
        [created.id, wallet],
      )
      return created
    })
    res.status(201).json({ ...org, role: 'owner' })
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === '23505') {
      res.status(409).json({ error: 'An organization with that slug already exists' })
      return
    }
    throw error
  }
}))

app.get('/api/orgs', requireAuth, asyncHandler(async (req, res) => {
  const result = await query(
    `SELECT o.*, m.role
     FROM organizations o
     JOIN organization_members m ON m.org_id = o.id
     WHERE m.wallet_address = $1
     ORDER BY o.created_at ASC`,
    [req.walletAddress],
  )
  res.json({ organizations: result.rows })
}))

app.get('/api/orgs/:orgId', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const [orgResult, membersResult, policyResult] = await Promise.all([
    query('SELECT * FROM organizations WHERE id = $1', [orgId]),
    query('SELECT wallet_address, email, role, created_at FROM organization_members WHERE org_id = $1 ORDER BY created_at ASC', [orgId]),
    query('SELECT * FROM treasury_policies WHERE org_id = $1', [orgId]),
  ])
  if (!orgResult.rows[0]) {
    res.status(404).json({ error: 'Organization not found' })
    return
  }
  res.json({
    organization: orgResult.rows[0],
    role,
    members: membersResult.rows,
    policy: policyResult.rows[0] ?? null,
  })
}))

app.get('/api/orgs/:orgId/members', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const result = await query(
    'SELECT wallet_address, email, role, created_at FROM organization_members WHERE org_id = $1 ORDER BY created_at ASC',
    [orgId],
  )
  res.json({ members: result.rows })
}))

app.post('/api/orgs/:orgId/members', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || !canManage(role)) {
    res.status(403).json({ error: 'Only organization owners and admins can manage members' })
    return
  }
  const { walletAddress, role: memberRole, email } = req.body as { walletAddress?: string; role?: Role; email?: string }
  if (!isNonEmptyString(walletAddress) || !isValidAddress(walletAddress)) {
    res.status(400).json({ error: 'A valid member wallet address is required' })
    return
  }
  if (!memberRole || !ROLES.includes(memberRole)) {
    res.status(400).json({ error: 'Role must be owner, admin, treasurer, or viewer' })
    return
  }
  const normalizedEmail = typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : null
  if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    res.status(400).json({ error: 'Email address is not valid' })
    return
  }
  const normalized = normalizeAddress(walletAddress)
  const result = await query(
    `INSERT INTO organization_members (org_id, wallet_address, email, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (org_id, wallet_address) DO UPDATE SET role = EXCLUDED.role, email = COALESCE(EXCLUDED.email, organization_members.email)
     RETURNING wallet_address, email, role, created_at`,
    [orgId, normalized, normalizedEmail, memberRole],
  )
  await ensureDefaultPreferences(orgId, normalized)
  res.status(201).json({ member: result.rows[0] })
}))

app.patch('/api/orgs/:orgId/members/:wallet', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || !canManage(role)) {
    res.status(403).json({ error: 'Only organization owners and admins can manage members' })
    return
  }
  const target = normalizeAddress(req.params.wallet)
  const nextRole = (req.body as { role?: Role }).role
  if (!nextRole || !ROLES.includes(nextRole)) {
    res.status(400).json({ error: 'Role must be owner, admin, treasurer, or viewer' })
    return
  }
  const current = await query<{ role: Role }>(
    'SELECT role FROM organization_members WHERE org_id = $1 AND wallet_address = $2',
    [orgId, target],
  )
  if (!current.rows[0]) {
    res.status(404).json({ error: 'Member not found' })
    return
  }
  if (current.rows[0].role === 'owner' && nextRole !== 'owner') {
    const owners = await query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM organization_members WHERE org_id = $1 AND role = 'owner'",
      [orgId],
    )
    if ((owners.rows[0]?.count ?? 0) <= 1) {
      res.status(400).json({ error: 'An organization must keep at least one owner' })
      return
    }
  }
  const result = await query(
    'UPDATE organization_members SET role = $3 WHERE org_id = $1 AND wallet_address = $2 RETURNING wallet_address, email, role, created_at',
    [orgId, target, nextRole],
  )
  res.json({ member: result.rows[0] })
}))

app.delete('/api/orgs/:orgId/members/:wallet', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || !canManage(role)) {
    res.status(403).json({ error: 'Only organization owners and admins can manage members' })
    return
  }
  const target = normalizeAddress(req.params.wallet)
  const current = await query<{ role: Role }>(
    'SELECT role FROM organization_members WHERE org_id = $1 AND wallet_address = $2',
    [orgId, target],
  )
  if (!current.rows[0]) {
    res.status(404).json({ error: 'Member not found' })
    return
  }
  if (current.rows[0].role === 'owner') {
    const owners = await query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM organization_members WHERE org_id = $1 AND role = 'owner'",
      [orgId],
    )
    if ((owners.rows[0]?.count ?? 0) <= 1) {
      res.status(400).json({ error: 'An organization must keep at least one owner' })
      return
    }
  }
  await query('DELETE FROM organization_members WHERE org_id = $1 AND wallet_address = $2', [orgId, target])
  await query('DELETE FROM notification_preferences WHERE org_id = $1 AND wallet_address = $2', [orgId, target])
  res.json({ ok: true })
}))

// Notifications
app.get('/api/orgs/:orgId/notifications', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const [listResult, unreadResult] = await Promise.all([
    query(
      'SELECT * FROM notifications WHERE org_id = $1 AND wallet_address = $2 ORDER BY created_at DESC LIMIT 50',
      [orgId, req.walletAddress],
    ),
    query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM notifications WHERE org_id = $1 AND wallet_address = $2 AND read_at IS NULL',
      [orgId, req.walletAddress],
    ),
  ])
  res.json({ notifications: listResult.rows, unread: unreadResult.rows[0]?.count ?? 0 })
}))

app.get('/api/orgs/:orgId/notification-preferences', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  await ensureDefaultPreferences(orgId, req.walletAddress!)
  const result = await query(
    'SELECT * FROM notification_preferences WHERE org_id = $1 AND wallet_address = $2',
    [orgId, req.walletAddress],
  )
  res.json({ preferences: result.rows[0] })
}))

app.put('/api/orgs/:orgId/notification-preferences', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const body = req.body as Partial<Record<'payrollFunded' | 'paymentClaimed' | 'runExpired' | 'reportReady' | 'treasuryApproval', boolean>>
  const mapping: Array<[keyof typeof body, string]> = [
    ['payrollFunded', 'payroll_funded'],
    ['paymentClaimed', 'payment_claimed'],
    ['runExpired', 'run_expired'],
    ['reportReady', 'report_ready'],
    ['treasuryApproval', 'treasury_approval'],
  ]
  const current = await query<Record<string, boolean>>(
    'SELECT payroll_funded, payment_claimed, run_expired, report_ready, treasury_approval FROM notification_preferences WHERE org_id = $1 AND wallet_address = $2',
    [orgId, req.walletAddress],
  )
  if (!current.rows[0]) await ensureDefaultPreferences(orgId, req.walletAddress!)
  const values: Record<string, boolean> = {}
  for (const [key, column] of mapping) {
    const existing = await query<Record<string, boolean>>(
      'SELECT payroll_funded, payment_claimed, run_expired, report_ready, treasury_approval FROM notification_preferences WHERE org_id = $1 AND wallet_address = $2',
      [orgId, req.walletAddress],
    )
    values[column] = typeof body[key] === 'boolean' ? body[key]! : (existing.rows[0]?.[column] ?? true)
  }
  const result = await query(
    `UPDATE notification_preferences
     SET payroll_funded = $3, payment_claimed = $4, run_expired = $5, report_ready = $6, treasury_approval = $7, updated_at = now()
     WHERE org_id = $1 AND wallet_address = $2
     RETURNING *`,
    [orgId, req.walletAddress, values.payroll_funded, values.payment_claimed, values.run_expired, values.report_ready, values.treasury_approval],
  )
  res.json({ preferences: result.rows[0] })
}))

app.patch('/api/orgs/:orgId/notifications/:notificationId/read', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  const notificationId = parseId(req.params.notificationId)
  if (!orgId || !notificationId) {
    res.status(400).json({ error: 'Invalid notification id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const result = await query(
    'UPDATE notifications SET read_at = now() WHERE id = $1 AND org_id = $2 AND wallet_address = $3 RETURNING *',
    [notificationId, orgId, req.walletAddress],
  )
  if (!result.rows[0]) {
    res.status(404).json({ error: 'Notification not found' })
    return
  }
  res.json({ notification: result.rows[0] })
}))

app.post('/api/orgs/:orgId/notifications/test', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const result = await query(
    'INSERT INTO notifications (org_id, wallet_address, type, title, body, metadata) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [orgId, req.walletAddress, 'test', 'Test notification', 'This confirms workspace notifications are working.', JSON.stringify({ source: 'workspace-test' })],
  )
  res.status(201).json({ notification: result.rows[0] })
}))

// Compliance reports
app.get('/api/orgs/:orgId/reports', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const result = await query('SELECT * FROM compliance_reports WHERE org_id = $1 ORDER BY created_at DESC LIMIT 50', [orgId])
  res.json({ reports: result.rows })
}))

app.post('/api/orgs/:orgId/reports', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || (!canManage(role) && role !== 'treasurer')) {
    res.status(403).json({ error: 'Only owners, admins, and treasurers can create compliance reports' })
    return
  }
  const { title, reportType, periodStart, periodEnd, summary } = req.body as {
    title?: string
    reportType?: string
    periodStart?: string | null
    periodEnd?: string | null
    summary?: Record<string, unknown>
  }
  if (!isNonEmptyString(title, 2, 120)) {
    res.status(400).json({ error: 'Report title must be between 2 and 120 characters' })
    return
  }
  if (!isNonEmptyString(reportType, 2, 40)) {
    res.status(400).json({ error: 'Report type is required' })
    return
  }
  if (summary !== undefined && (typeof summary !== 'object' || summary === null || Array.isArray(summary))) {
    res.status(400).json({ error: 'Summary must be an object' })
    return
  }
  if (summary && hasSensitiveKeys(summary)) {
    res.status(400).json({ error: 'Report summary must not contain plaintext payroll amounts' })
    return
  }
  const result = await query(
    `INSERT INTO compliance_reports (org_id, title, report_type, period_start, period_end, summary, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [orgId, title.trim(), reportType.trim(), periodStart || null, periodEnd || null, JSON.stringify(summary ?? {}), req.walletAddress],
  )
  const report = result.rows[0]
  await notifyOrg(orgId, 'report_ready', `Compliance report ready: ${report.title}`, 'A new public-metadata compliance report is available in the workspace.', { reportId: report.id, reportType: report.report_type })
  res.status(201).json({ report })
}))

function csvEscape(value: unknown): string {
  const text = value === null || value === undefined
    ? ''
    : typeof value === 'string'
      ? value
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

app.get('/api/orgs/:orgId/reports/:reportId/export', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  const reportId = parseId(req.params.reportId)
  if (!orgId || !reportId) {
    res.status(400).json({ error: 'Invalid report id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const result = await query('SELECT * FROM compliance_reports WHERE id = $1 AND org_id = $2', [reportId, orgId])
  const report = result.rows[0]
  if (!report) {
    res.status(404).json({ error: 'Report not found' })
    return
  }
  if (req.query.format === 'json') {
    res.json({ report })
    return
  }
  const summary = (report.summary ?? {}) as Record<string, unknown>
  const lines: string[] = []
  lines.push('section,key,value')
  const metadata: Record<string, unknown> = {
    id: report.id,
    title: report.title,
    report_type: report.report_type,
    status: report.status,
    period_start: report.period_start,
    period_end: report.period_end,
    created_by: report.created_by,
    created_at: report.created_at,
  }
  for (const [key, value] of Object.entries(metadata)) {
    lines.push(['report', key, value].map(csvEscape).join(','))
  }
  const runs = Array.isArray(summary.runs) ? summary.runs as Array<Record<string, unknown>> : []
  if (runs.length > 0) {
    const keys = Object.keys(runs[0])
    lines.push('')
    lines.push(['run', ...keys].map(csvEscape).join(','))
    for (const run of runs) lines.push(['run', ...keys.map((key) => run[key])].map(csvEscape).join(','))
  }
  const activity = Array.isArray(summary.activity) ? summary.activity as Array<Record<string, unknown>> : []
  if (activity.length > 0) {
    const keys = Object.keys(activity[0])
    lines.push('')
    lines.push(['activity', ...keys].map(csvEscape).join(','))
    for (const item of activity) lines.push(['activity', ...keys.map((key) => item[key])].map(csvEscape).join(','))
  }
  res.setHeader('content-type', 'text/csv; charset=utf-8')
  res.setHeader('content-disposition', `attachment; filename="compliance-report-${report.id}.csv"`)
  res.send(lines.join('\n'))
}))

app.delete('/api/orgs/:orgId/reports/:reportId', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  const reportId = parseId(req.params.reportId)
  if (!orgId || !reportId) {
    res.status(400).json({ error: 'Invalid report id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || (!canManage(role) && role !== 'treasurer')) {
    res.status(403).json({ error: 'Only owners, admins, and treasurers can delete compliance reports' })
    return
  }
  const result = await query('DELETE FROM compliance_reports WHERE id = $1 AND org_id = $2 RETURNING id', [reportId, orgId])
  if (!result.rows[0]) {
    res.status(404).json({ error: 'Report not found' })
    return
  }
  res.json({ ok: true })
}))

app.get('/api/orgs/:orgId/reports/:reportId', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  const reportId = parseId(req.params.reportId)
  if (!orgId || !reportId) {
    res.status(400).json({ error: 'Invalid report id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const result = await query('SELECT * FROM compliance_reports WHERE id = $1 AND org_id = $2', [reportId, orgId])
  if (!result.rows[0]) {
    res.status(404).json({ error: 'Report not found' })
    return
  }
  res.json({ report: result.rows[0] })
}))

// Treasury policy and approvals
app.get('/api/orgs/:orgId/treasury/policy', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  await query(
    'INSERT INTO treasury_policies (org_id, updated_by) VALUES ($1, $2) ON CONFLICT (org_id) DO NOTHING',
    [orgId, req.walletAddress],
  )
  const result = await query('SELECT * FROM treasury_policies WHERE org_id = $1', [orgId])
  res.json({ policy: result.rows[0] })
}))

app.put('/api/orgs/:orgId/treasury/policy', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || (!canManage(role) && role !== 'treasurer')) {
    res.status(403).json({ error: 'Only owners, admins, and treasurers can update treasury policy' })
    return
  }
  const { requireFundingApproval, requireReclaimApproval, requiredApprovals } = req.body as {
    requireFundingApproval?: boolean
    requireReclaimApproval?: boolean
    requiredApprovals?: number
  }
  if (typeof requireFundingApproval !== 'boolean' || typeof requireReclaimApproval !== 'boolean') {
    res.status(400).json({ error: 'Approval requirements must be boolean values' })
    return
  }
  if (!Number.isInteger(requiredApprovals) || requiredApprovals! < 1 || requiredApprovals! > 5) {
    res.status(400).json({ error: 'requiredApprovals must be an integer between 1 and 5' })
    return
  }
  const result = await query(
    `INSERT INTO treasury_policies (org_id, require_funding_approval, require_reclaim_approval, required_approvals, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (org_id) DO UPDATE SET
       require_funding_approval = EXCLUDED.require_funding_approval,
       require_reclaim_approval = EXCLUDED.require_reclaim_approval,
       required_approvals = EXCLUDED.required_approvals,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()
     RETURNING *`,
    [orgId, requireFundingApproval, requireReclaimApproval, requiredApprovals, req.walletAddress],
  )
  res.json({ policy: result.rows[0] })
}))

app.get('/api/orgs/:orgId/treasury/approvals/check', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const actionType = typeof req.query.actionType === 'string' ? req.query.actionType : ''
  if (actionType !== 'fund_run' && actionType !== 'reclaim_unclaimed') {
    res.status(400).json({ error: 'actionType must be fund_run or reclaim_unclaimed' })
    return
  }
  const rawRunId = typeof req.query.runId === 'string' ? req.query.runId : ''
  const runId = Number.parseInt(rawRunId, 10)
  if (!Number.isInteger(runId) || runId < 0) {
    res.status(400).json({ error: 'runId must be a non-negative integer' })
    return
  }
  const policyResult = await query<{ require_funding_approval: boolean; require_reclaim_approval: boolean; required_approvals: number }>(
    'SELECT require_funding_approval, require_reclaim_approval, required_approvals FROM treasury_policies WHERE org_id = $1',
    [orgId],
  )
  const policy = policyResult.rows[0] ?? { require_funding_approval: false, require_reclaim_approval: false, required_approvals: 1 }
  const required = actionType === 'fund_run' ? policy.require_funding_approval : policy.require_reclaim_approval
  if (!required) {
    res.json({ required: false, approved: true, status: 'not_required', approvalId: null, pendingApprovalId: null })
    return
  }
  const [approvedResult, pendingResult] = await Promise.all([
    query<{ id: number }>(
      'SELECT id FROM treasury_approvals WHERE org_id = $1 AND action_type = $2 AND run_id = $3 AND status = $4 ORDER BY created_at DESC LIMIT 1',
      [orgId, actionType, runId, 'approved'],
    ),
    query<{ id: number }>(
      'SELECT id FROM treasury_approvals WHERE org_id = $1 AND action_type = $2 AND run_id = $3 AND status = $4 ORDER BY created_at DESC LIMIT 1',
      [orgId, actionType, runId, 'pending'],
    ),
  ])
  res.json({
    required: true,
    approved: Boolean(approvedResult.rows[0]),
    status: approvedResult.rows[0] ? 'approved' : pendingResult.rows[0] ? 'pending' : 'missing',
    approvalId: approvedResult.rows[0]?.id ?? null,
    pendingApprovalId: pendingResult.rows[0]?.id ?? null,
  })
}))

app.get('/api/orgs/:orgId/treasury/approvals', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const result = await query('SELECT * FROM treasury_approvals WHERE org_id = $1 ORDER BY created_at DESC LIMIT 50', [orgId])
  res.json({ approvals: result.rows })
}))

app.post('/api/orgs/:orgId/treasury/approvals', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  if (!orgId) {
    res.status(400).json({ error: 'Invalid organization id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role) {
    res.status(403).json({ error: 'Not a member of this organization' })
    return
  }
  const { actionType, runId, metadata } = req.body as {
    actionType?: 'fund_run' | 'reclaim_unclaimed'
    runId?: number
    metadata?: Record<string, unknown>
  }
  if (actionType !== 'fund_run' && actionType !== 'reclaim_unclaimed') {
    res.status(400).json({ error: 'actionType must be fund_run or reclaim_unclaimed' })
    return
  }
  if (!Number.isInteger(runId) || runId! < 0) {
    res.status(400).json({ error: 'runId must be a non-negative integer' })
    return
  }
  if (metadata !== undefined && (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata))) {
    res.status(400).json({ error: 'metadata must be an object' })
    return
  }
  if (metadata && hasSensitiveKeys(metadata)) {
    res.status(400).json({ error: 'Approval metadata must not contain plaintext payroll amounts' })
    return
  }
  const policyResult = await query<{ require_funding_approval: boolean; require_reclaim_approval: boolean; required_approvals: number }>(
    'SELECT require_funding_approval, require_reclaim_approval, required_approvals FROM treasury_policies WHERE org_id = $1',
    [orgId],
  )
  const policy = policyResult.rows[0] ?? { require_funding_approval: false, require_reclaim_approval: false, required_approvals: 1 }
  const approvalRequired = actionType === 'fund_run' ? policy.require_funding_approval : policy.require_reclaim_approval
  const requiredApprovals = approvalRequired ? policy.required_approvals : 1
  const status = approvalRequired ? 'pending' : 'approved'
  const result = await query(
    `INSERT INTO treasury_approvals (org_id, action_type, run_id, requested_by, status, required_approvals, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [orgId, actionType, runId, req.walletAddress, status, requiredApprovals, JSON.stringify(metadata ?? {})],
  )
  const approval = result.rows[0]
  if (status === 'pending') {
    await notifyOrg(orgId, 'treasury_approval', `Approval requested: ${actionType} run #${runId}`, `A treasury action needs ${requiredApprovals} approval(s).`, { approvalId: approval.id, actionType, runId })
  }
  res.status(201).json({ approval })
}))

app.post('/api/orgs/:orgId/treasury/approvals/:approvalId/approve', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  const approvalId = parseId(req.params.approvalId)
  if (!orgId || !approvalId) {
    res.status(400).json({ error: 'Invalid approval id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || !canApprove(role)) {
    res.status(403).json({ error: 'Only owners, admins, and treasurers can approve treasury actions' })
    return
  }
  const result = await query<{ id: number; action_type: string; run_id: number; requested_by: string; status: string; required_approvals: number; approvals: string[]; metadata: Record<string, unknown> }>(
    'SELECT * FROM treasury_approvals WHERE id = $1 AND org_id = $2',
    [approvalId, orgId],
  )
  const approval = result.rows[0]
  if (!approval) {
    res.status(404).json({ error: 'Approval request not found' })
    return
  }
  if (approval.status !== 'pending') {
    res.status(400).json({ error: 'Approval request is already resolved' })
    return
  }
  const approvals = Array.isArray(approval.approvals) ? approval.approvals : []
  if (approvals.includes(req.walletAddress!)) {
    res.status(400).json({ error: 'You have already approved this request' })
    return
  }
  const nextApprovals = [...approvals, req.walletAddress!]
  const nextStatus = nextApprovals.length >= approval.required_approvals ? 'approved' : 'pending'
  const updated = await query(
    'UPDATE treasury_approvals SET approvals = $3, status = $4, updated_at = now() WHERE id = $1 AND org_id = $2 RETURNING *',
    [approvalId, orgId, JSON.stringify(nextApprovals), nextStatus],
  )
  await notifyWallet(orgId, approval.requested_by, 'treasury_approval', `Treasury request ${nextStatus}`, `${approval.action_type} for run #${approval.run_id} is now ${nextStatus}.`, { approvalId, actionType: approval.action_type, runId: approval.run_id })
  res.json({ approval: updated.rows[0] })
}))

app.post('/api/orgs/:orgId/treasury/approvals/:approvalId/reject', requireAuth, asyncHandler(async (req, res) => {
  const orgId = parseId(req.params.orgId)
  const approvalId = parseId(req.params.approvalId)
  if (!orgId || !approvalId) {
    res.status(400).json({ error: 'Invalid approval id' })
    return
  }
  const role = await ensureOrgMember(orgId, req.walletAddress!)
  if (!role || !canApprove(role)) {
    res.status(403).json({ error: 'Only owners, admins, and treasurers can reject treasury actions' })
    return
  }
  const result = await query<{ id: number; action_type: string; run_id: number; requested_by: string; status: string }>(
    'SELECT id, action_type, run_id, requested_by, status FROM treasury_approvals WHERE id = $1 AND org_id = $2',
    [approvalId, orgId],
  )
  const approval = result.rows[0]
  if (!approval) {
    res.status(404).json({ error: 'Approval request not found' })
    return
  }
  if (approval.status !== 'pending') {
    res.status(400).json({ error: 'Approval request is already resolved' })
    return
  }
  const updated = await query(
    "UPDATE treasury_approvals SET status = 'rejected', updated_at = now() WHERE id = $1 AND org_id = $2 RETURNING *",
    [approvalId, orgId],
  )
  await notifyWallet(orgId, approval.requested_by, 'treasury_approval', 'Treasury request rejected', `${approval.action_type} for run #${approval.run_id} was rejected.`, { approvalId, actionType: approval.action_type, runId: approval.run_id })
  res.json({ approval: updated.rows[0] })
}))

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error)
  res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' })
})

app.listen(port, () => {
  console.log(`PayFlow workspace API listening on http://localhost:${port}`)
  void cleanupExpiredAuth().catch((error) => console.error('Auth cleanup failed', error))
  const cleanupTimer = setInterval(() => {
    void cleanupExpiredAuth().catch((error) => console.error('Auth cleanup failed', error))
  }, 60 * 60 * 1000)
  cleanupTimer.unref()
})
