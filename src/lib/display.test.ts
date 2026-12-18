import { describe, expect, it } from 'vitest'
import type { Hash } from 'viem'
import {
  errorMessage,
  formatTokenAmount,
  mapOnChainActivity,
  mapOnChainPayment,
  mapOnChainRun,
} from './display'
import type { OnChainActivity, OnChainPayrollRun, OnChainRecipientPayment } from './privatePayroll'

describe('display helpers', () => {
  it('maps onchain payroll runs to dashboard runs', () => {
    const run: OnChainPayrollRun = {
      runId: 7,
      status: 'Funded',
      createdAt: 1_767_225_600,
      recipientCount: 2,
      claimedCount: 1,
      recipients: ['0x1111111111111111111111111111111111111111'],
    }
    const mapped = mapOnChainRun(run)
    expect(mapped.id).toBe('RUN-0007')
    expect(mapped.name).toBe('Payroll run #7')
    expect(mapped.status).toBe('Funded')
    expect(mapped.recipients).toBe(2)
    expect(mapped.claimed).toBe(1)
    expect(mapped.chainRunId).toBe(7)
    expect(mapped.recipientAddresses).toEqual(run.recipients)
  })

  it('maps recipient payment status', () => {
    const base: OnChainRecipientPayment = {
      runId: 3,
      recipient: '0x1111111111111111111111111111111111111111',
      status: 'Funded',
      claimed: false,
      createdAt: 1_767_225_600,
      recipientCount: 2,
      claimedCount: 0,
    }
    expect(mapOnChainPayment(base).status).toBe('Claimable')
    expect(mapOnChainPayment({ ...base, claimed: true }).status).toBe('Claimed')
    expect(mapOnChainPayment({ ...base, status: 'Draft' }).status).toBe('Pending')
    expect(mapOnChainPayment({ ...base, status: 'Cancelled' }).status).toBe('Cancelled')
  })

  it('maps onchain activity to public activity items', () => {
    const activity: OnChainActivity = {
      id: 'tx-0',
      runId: 2,
      eventName: 'PaymentClaimed',
      title: 'Payment claimed',
      detail: 'Run #2 · 0x1111...1111',
      time: 'Just now',
      icon: 'claimed',
      txHash: '0xabc' as Hash,
    }
    const mapped = mapOnChainActivity(activity)
    expect(mapped).toMatchObject({
      title: 'Payment claimed',
      detail: 'Run #2 · 0x1111...1111',
      icon: 'claimed',
      txHash: '0xabc',
      runId: 2,
      eventName: 'PaymentClaimed',
    })
  })

  it('formats token amounts with six decimals', () => {
    expect(formatTokenAmount(2_400_000_000n)).toBe('2,400.00 cUSDT')
    expect(formatTokenAmount(0n)).toBe('0.00 cUSDT')
  })

  it('extracts readable error messages', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom')
    expect(errorMessage(Object.assign(new Error('long message'), { shortMessage: 'short reason' }))).toBe('short reason')
    expect(errorMessage('nope')).toBe('Transaction failed')
  })
})
