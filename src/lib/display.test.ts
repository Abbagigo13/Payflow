import { describe, expect, it } from 'vitest'
import type { Hash } from 'viem'
import {
  administratorMismatchMessage,
  CONTRACT_ERROR_MESSAGES,
  errorMessage,
  formatClaimDeadline,
  formatTokenAmount,
  isClaimWindowClosed,
  isClaimWindowClosedError,
  isContractAdministrator,
  mapContractError,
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
      claimDeadline: 1_767_225_600,
      recipients: ['0x1111111111111111111111111111111111111111'],
    }
    const mapped = mapOnChainRun(run)
    expect(mapped.id).toBe('RUN-0007')
    expect(mapped.name).toBe('Payroll run #7')
    expect(mapped.status).toBe('Funded')
    expect(mapped.recipients).toBe(2)
    expect(mapped.claimed).toBe(1)
    expect(mapped.chainRunId).toBe(7)
    expect(mapped.claimDeadline).toBe(1_767_225_600)
    expect(mapped.recipientAddresses).toEqual(run.recipients)
  })

  it('maps expired runs and payments', () => {
    const expiredRun = mapOnChainRun({
      runId: 9,
      status: 'Expired',
      createdAt: 1_767_225_600,
      recipientCount: 2,
      claimedCount: 1,
      claimDeadline: 1_767_225_600,
      recipients: [],
    })
    expect(expiredRun.status).toBe('Expired')

    const expiredPayment = mapOnChainPayment({
      runId: 9,
      recipient: '0x1111111111111111111111111111111111111111',
      status: 'Expired',
      claimed: false,
      createdAt: 1_767_225_600,
      recipientCount: 2,
      claimedCount: 1,
      claimDeadline: 1_767_225_600,
    })
    expect(expiredPayment.status).toBe('Expired')
    expect(expiredPayment.claimDeadline).toBe(1_767_225_600)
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
      claimDeadline: 1_767_225_600,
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
    expect(formatTokenAmount(2_400_000_000n)).toBe('2,400.00 cUSDCMock')
    expect(formatTokenAmount(0n)).toBe('0.00 cUSDCMock')
  })

  it('formats and checks claim deadlines', () => {
    const deadline = Date.UTC(2027, 0, 15, 12) / 1000
    expect(formatClaimDeadline(0)).toBe('')
    expect(formatClaimDeadline(deadline)).toBe('Jan 15, 2027')
    expect(isClaimWindowClosed(deadline, deadline)).toBe(false)
    expect(isClaimWindowClosed(deadline, deadline + 1)).toBe(true)
    expect(isClaimWindowClosed(0, deadline + 1)).toBe(false)
  })

  it('recognizes ClaimWindowClosed errors', () => {
    expect(isClaimWindowClosedError(new Error('reverted: ClaimWindowClosed'))).toBe(true)
    expect(isClaimWindowClosedError(Object.assign(new Error('failed'), { shortMessage: 'ClaimWindowClosed' }))).toBe(true)
    expect(isClaimWindowClosedError(new Error('some other error'))).toBe(false)
  })

  it('extracts readable error messages', () => {
    expect(errorMessage(new Error('boom'))).toBe('boom')
    expect(errorMessage(Object.assign(new Error('long message'), { shortMessage: 'short reason' }))).toBe('short reason')
    expect(errorMessage('nope')).toBe('Transaction failed')
  })

  it('compares the connected wallet with the contract administrator case-insensitively', () => {
    const admin = '0x2A9DdA16F68C4e67A4a889b662be682c2E784454'
    expect(isContractAdministrator(admin.toLowerCase(), admin)).toBe(true)
    expect(isContractAdministrator('0x1756aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab477', admin)).toBe(false)
    expect(isContractAdministrator(null, admin)).toBe(false)
    expect(isContractAdministrator(admin, null)).toBe(false)
  })

  it('builds the administrator mismatch banner message', () => {
    const message = administratorMismatchMessage(
      '0x1756aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaab477',
      '0x2a9dda16f68c4e67a4a889b662be682c2e784454',
    )
    expect(message).toBe("Connected wallet 0x1756…b477 is not this contract's administrator (0x2a9d…4454). Switch account in your wallet.")
  })

  it('maps custom contract errors to friendly messages', () => {
    for (const name of ['NotAdministrator', 'InvalidStatus', 'ClaimWindowClosed', 'ClaimWindowOpen', 'AlreadyClaimed', 'UnknownPayment', 'DuplicateRecipient', 'FundingNotSubmitted']) {
      expect(mapContractError(new Error(`reverted with the following reason: ${name}()`))).toBe(CONTRACT_ERROR_MESSAGES[name])
      expect(mapContractError({ cause: { data: { errorName: name } } })).toBe(CONTRACT_ERROR_MESSAGES[name])
    }
    expect(mapContractError(new Error('network timeout'))).toBeNull()
  })
})