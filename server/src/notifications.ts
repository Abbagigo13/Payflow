import { query } from './db.js'

type DeliveryResult = {
  status: 'delivered' | 'failed' | 'in_app'
  error?: string
}

async function sendWebhook(orgId: number, notificationId: number, wallet: string, type: string, title: string, body: string, metadata: Record<string, unknown>): Promise<void> {
  const url = process.env.NOTIFICATION_WEBHOOK_URL
  if (!url) throw new Error('Webhook not configured')
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (process.env.NOTIFICATION_WEBHOOK_SECRET) headers.authorization = `Bearer ${process.env.NOTIFICATION_WEBHOOK_SECRET}`
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      event: 'payflow.notification',
      notificationId,
      orgId,
      wallet,
      type,
      title,
      body,
      metadata,
    }),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`Webhook returned ${response.status}`)
}

async function sendEmail(email: string, title: string, body: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) throw new Error('Email provider not configured')
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.NOTIFICATION_FROM_EMAIL || 'PayFlow Private <notifications@payflow.local>',
      to: [email],
      subject: title,
      text: body,
    }),
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`)
}

export async function deliverNotification(params: {
  orgId: number
  notificationId: number
  wallet: string
  type: string
  title: string
  body: string
  metadata: Record<string, unknown>
}): Promise<DeliveryResult> {
  const member = await query<{ email: string | null }>(
    'SELECT email FROM organization_members WHERE org_id = $1 AND wallet_address = $2',
    [params.orgId, params.wallet],
  )
  const email = member.rows[0]?.email?.trim()
  const attempts: Promise<void>[] = []

  if (process.env.NOTIFICATION_WEBHOOK_URL) {
    attempts.push(sendWebhook(params.orgId, params.notificationId, params.wallet, params.type, params.title, params.body, params.metadata))
  }
  if (process.env.RESEND_API_KEY && email) {
    attempts.push(sendEmail(email, params.title, params.body))
  }

  if (attempts.length === 0) return { status: 'in_app' }

  const results = await Promise.allSettled(attempts)
  const errors = results
    .filter((result): result is PromiseRejectedResult => result.status === 'rejected')
    .map((result) => result.reason instanceof Error ? result.reason.message : String(result.reason))

  if (errors.length === results.length) {
    return { status: 'failed', error: errors.join('; ') }
  }
  return { status: 'delivered' }
}

export async function recordDelivery(params: {
  orgId: number
  notificationId: number
  wallet: string
  type: string
  title: string
  body: string
  metadata: Record<string, unknown>
}): Promise<void> {
  try {
    const result = await deliverNotification(params)
    await query(
      'UPDATE notifications SET delivery_status = $2, delivery_error = $3, delivered_at = $4 WHERE id = $1',
      [params.notificationId, result.status, result.error ?? null, result.status === 'delivered' ? new Date().toISOString() : null],
    )
  } catch (error) {
    await query(
      "UPDATE notifications SET delivery_status = 'failed', delivery_error = $2 WHERE id = $1",
      [params.notificationId, error instanceof Error ? error.message : 'Delivery failed'],
    ).catch(() => undefined)
  }
}
