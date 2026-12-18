import { formatUnits, type Address } from 'viem'
import type { OnChainActivity, OnChainPayrollRun, OnChainRecipientPayment } from './privatePayroll'

export type RunStatus = 'Draft' | 'Approved' | 'Funded' | 'Completed' | 'Cancelled'
export type PaymentStatus = 'Claimable' | 'Claimed' | 'Pending' | 'Cancelled'

export type PayrollRun = {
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
    recipientAddresses: run.recipients,
  }
}

export function mapOnChainPayment(payment: OnChainRecipientPayment): Payment {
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
  return `${Number(formatUnits(value, 6)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} cUSDT`
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    const shortMessage = (error as { shortMessage?: string }).shortMessage
    return shortMessage || error.message.split('\n')[0]
  }
  return 'Transaction failed'
}
