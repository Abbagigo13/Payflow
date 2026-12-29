import { describe, expect, it } from 'vitest'
import { isZeroHandle, NO_TOKEN_BALANCE_MESSAGE, planTestTokenSteps, TEST_TOKEN_AMOUNT } from './testTokens'

describe('planTestTokenSteps', () => {
  it('does all three steps for a fresh wallet', () => {
    expect(planTestTokenSteps({ balance: 0n, allowance: 0n, amount: TEST_TOKEN_AMOUNT })).toEqual(['mint', 'approve', 'wrap'])
  })

  it('skips minting when the wallet already holds enough mock USDC', () => {
    expect(planTestTokenSteps({ balance: TEST_TOKEN_AMOUNT, allowance: 0n, amount: TEST_TOKEN_AMOUNT })).toEqual(['approve', 'wrap'])
  })

  it('only wraps when mock USDC and the allowance are already in place', () => {
    expect(planTestTokenSteps({ balance: TEST_TOKEN_AMOUNT, allowance: TEST_TOKEN_AMOUNT, amount: TEST_TOKEN_AMOUNT })).toEqual(['wrap'])
  })

  it('re-approves when the allowance is too small', () => {
    expect(planTestTokenSteps({ balance: TEST_TOKEN_AMOUNT * 2n, allowance: 1n, amount: TEST_TOKEN_AMOUNT })).toEqual(['approve', 'wrap'])
  })
})

describe('isZeroHandle', () => {
  it('detects the empty handle of a wallet that never held the token', () => {
    expect(isZeroHandle('0x' + '0'.repeat(64))).toBe(true)
  })

  it('does not treat a real handle as empty', () => {
    expect(isZeroHandle('0x' + '0'.repeat(63) + '1')).toBe(false)
    expect(isZeroHandle('0xabc')).toBe(false)
  })

  it('has a message that tells the user what to do', () => {
    expect(NO_TOKEN_BALANCE_MESSAGE).toContain('Get test tokens')
  })
})