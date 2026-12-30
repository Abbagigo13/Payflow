import { isNetworkUnreachable, NETWORK_UNREACHABLE_MESSAGE } from './network'
import { formatUnits, type Address } from 'viem'
import type { OnChainActivity, OnChainPayrollRun, OnChainRecipientPayment } from './privatePayroll'

export type RunStatus = 'Draft' | 'Approved' | 'Funded' | 'Completed' | 'Cancelled' | 'Expired'
export type PaymentStatus = 'Claimable' | 'Claimed' | 'Pending' | 'Cancelled' | 'Expired'

export type PayrollRun = {
  id: string
  name: string
  status: RunStatus
  recipients: number
  claimed: number
  created: string
  date: string
  chainRunId?: number
  claimDeadline?: number
  recipientAddresses?: Address[]
}

export type ActivityItem = {
  title: string
  detail: string
  time: string
  icon: 'funded' | 'claimed' | 'approved'
  txHash?: string
  runId?: number
  eventName?: string
}

export type Payment = {
  id: string
  run: string
  date: string
  status: PaymentStatus
  amount: string
  tx: string
  chainRunId?: number
  claimDeadline?: number
}

export function formatRunDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

export function mapOnChainRun(run: OnChainPayrollRun): PayrollRun {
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
    claimDeadline: run.claimDeadline,
    recipientAddresses: run.recipients,
  }
}

export function mapOnChainPayment(payment: OnChainRecipientPayment): Payment {
  const status: PaymentStatus = payment.claimed
    ? 'Claimed'
    : payment.status === 'Funded'
      ? 'Claimable'
      : payment.status === 'Expired'
        ? 'Expired'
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
    claimDeadline: payment.claimDeadline,
  }
}

export function mapOnChainActivity(activity: OnChainActivity): ActivityItem {
  return {
    title: activity.title,
    detail: activity.detail,
    time: activity.time,
    icon: activity.icon,
    txHash: activity.txHash,
    runId: activity.runId,
    eventName: activity.eventName,
  }
}

export function formatTokenAmount(value: bigint): string {
  return `${Number(formatUnits(value, 6)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} cUSDCMock`
}

export function errorMessage(error: unknown): string {
  if (isNetworkUnreachable(error)) return NETWORK_UNREACHABLE_MESSAGE
  if (error instanceof Error) {
    const shortMessage = (error as { shortMessage?: string }).shortMessage
    return shortMessage || error.message.split('\n')[0]
  }
  return 'Transaction failed'
}

export function formatClaimDeadline(deadline: number): string {
  if (!deadline) return ''
  return new Date(deadline * 1000).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
}

export function isClaimWindowClosed(deadline: number, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  return deadline > 0 && nowSeconds > deadline
}

export function isClaimWindowClosedError(error: unknown): boolean {
  const text = [
    error instanceof Error ? error.message : '',
    (error as { shortMessage?: string } | null)?.shortMessage ?? '',
    (error as { details?: string } | null)?.details ?? '',
  ].join(' ')
  return text.includes('ClaimWindowClosed')
}

export const CONTRACT_ERROR_MESSAGES: Record<string, string> = {
  NotAdministrator: "Connected wallet is not this contract's administrator. Switch account in your wallet.",
  InvalidStatus: "This action is not available for the payroll run's current status.",
  ClaimWindowClosed: 'The claim window for this run has closed.',
  ClaimWindowOpen: 'The claim window is still open. Try again after the claim deadline.',
  AlreadyClaimed: 'This payment has already been claimed.',
  UnknownPayment: 'No payment exists for this wallet in this run.',
  DuplicateRecipient: 'This recipient already has a payment in this run.',
  FundingNotSubmitted: 'Fund this run before opening claims.',
}

function collectErrorText(error: unknown, depth = 0): string {
  if (depth > 5 || error === null || error === undefined) return ''
  if (typeof error === 'string') return error
  if (typeof error !== 'object') return String(error)
  if (Array.isArray(error)) return error.map((entry) => collectErrorText(entry, depth + 1)).join(' ')
  const record = error as Record<string, unknown>
  const parts: string[] = []
  for (const key of ['name', 'message', 'shortMessage', 'details', 'errorName']) {
    const value = record[key]
    if (typeof value === 'string') parts.push(value)
  }
  if (record.cause) parts.push(collectErrorText(record.cause, depth + 1))
  if (record.data) parts.push(collectErrorText(record.data, depth + 1))
  if (record.metaMessages) parts.push(collectErrorText(record.metaMessages, depth + 1))
  return parts.join(' ')
}

export function mapContractError(error: unknown): string | null {
  const text = collectErrorText(error)
  for (const [name, message] of Object.entries(CONTRACT_ERROR_MESSAGES)) {
    if (text.includes(name)) return message
  }
  return null
}

export function friendlyErrorMessage(error: unknown): string {
  return mapContractError(error) ?? errorMessage(error)
}

export function isContractAdministrator(connectedAddress: string | null | undefined, administrator: string | null | undefined): boolean {
  if (!connectedAddress || !administrator) return false
  return connectedAddress.trim().toLowerCase() === administrator.trim().toLowerCase()
}

export function formatAdminAddress(address: string): string {
  if (address.length <= 10) return address
  return `0x${address.slice(2, 6)}…${address.slice(-4)}`
}

export function administratorMismatchMessage(connectedAddress: string, administrator: string): string {
  return `Connected wallet ${formatAdminAddress(connectedAddress)} is not this contract's administrator (${formatAdminAddress(administrator)}). Switch account in your wallet.`
}