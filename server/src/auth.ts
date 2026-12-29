import crypto from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { isAddress, verifyMessage, type Address } from 'viem'
import { query } from './db.js'

export type AuthedRequest = Request & { walletAddress?: string }

const NONCE_TTL_MS = 10 * 60 * 1000
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function normalizeAddress(address: string | string[]): string {
  const value = Array.isArray(address) ? address[0] ?? '' : address
  return value.trim().toLowerCase()
}

export function isValidAddress(address: string): boolean {
  return isAddress(address)
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return undefined
  return header.slice('Bearer '.length).trim()
}

export function signInMessage(address: string, nonce: string): string {
  return `PayFlow Private wants you to sign in with your wallet:\n${normalizeAddress(address)}\n\nNonce: ${nonce}`
}

export async function createNonce(address: string): Promise<{ nonce: string; message: string; expiresAt: string }> {
  const normalized = normalizeAddress(address)
  const nonce = crypto.randomBytes(16).toString('hex')
  const expiresAt = new Date(Date.now() + NONCE_TTL_MS)
  // Only replace a nonce that has already expired. Anyone can ask for a nonce for any address, so replacing a
  // live one would let a third party keep cancelling that wallet's pending sign-in.
  await query(
    `INSERT INTO auth_nonces (wallet_address, nonce, expires_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (wallet_address) DO UPDATE SET nonce = EXCLUDED.nonce, expires_at = EXCLUDED.expires_at, created_at = now()
     WHERE auth_nonces.expires_at <= now()`,
    [normalized, nonce, expiresAt.toISOString()],
  )
  const current = await query<{ nonce: string; expires_at: Date }>(
    'SELECT nonce, expires_at FROM auth_nonces WHERE wallet_address = $1',
    [normalized],
  )
  const row = current.rows[0]
  if (!row) throw new Error('Could not create a sign-in nonce')
  return {
    nonce: row.nonce,
    message: signInMessage(normalized, row.nonce),
    expiresAt: new Date(row.expires_at).toISOString(),
  }
}

export async function verifySignIn(address: string, signature: string): Promise<{ token: string; address: string; expiresAt: string }> {
  const normalized = normalizeAddress(address)
  if (!isValidAddress(address)) throw new Error('Invalid wallet address')
  if (!signature) throw new Error('Signature is required')

  const nonceResult = await query<{ nonce: string; expires_at: Date }>(
    'SELECT nonce, expires_at FROM auth_nonces WHERE wallet_address = $1',
    [normalized],
  )
  const stored = nonceResult.rows[0]
  if (!stored || new Date(stored.expires_at).getTime() < Date.now()) {
    throw new Error('Sign-in nonce expired. Request a new nonce.')
  }

  const message = signInMessage(normalized, stored.nonce)
  const valid = await verifyMessage({
    address: address as Address,
    message,
    signature: signature as `0x${string}`,
  }).catch(() => false)
  if (!valid) throw new Error('Invalid wallet signature')

  await query('DELETE FROM auth_nonces WHERE wallet_address = $1', [normalized])

  const token = crypto.randomBytes(32).toString('hex')
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  await query(
    'INSERT INTO sessions (token_hash, wallet_address, expires_at) VALUES ($1, $2, $3)',
    [hashToken(token), normalized, expiresAt.toISOString()],
  )

  return { token, address: normalized, expiresAt: expiresAt.toISOString() }
}

export async function deleteSession(token: string): Promise<void> {
  await query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
}

export async function cleanupExpiredAuth(): Promise<void> {
  await query('DELETE FROM sessions WHERE expires_at < now()')
  await query('DELETE FROM auth_nonces WHERE expires_at < now()')
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = getBearerToken(req)
    if (!token) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
    const result = await query<{ wallet_address: string }>(
      'SELECT wallet_address FROM sessions WHERE token_hash = $1 AND expires_at > now()',
      [hashToken(token)],
    )
    const session = result.rows[0]
    if (!session) {
      res.status(401).json({ error: 'Session expired or invalid' })
      return
    }
    ;(req as AuthedRequest).walletAddress = session.wallet_address
    next()
  } catch (error) {
    next(error)
  }
}
