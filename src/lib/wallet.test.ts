import { describe, expect, it } from 'vitest'
import { isExpectedChain, walletLabels } from './wallet'

describe('wallet helpers', () => {
  it('lists the curated wallet choices', () => {
    expect(Object.keys(walletLabels)).toEqual(['okx', 'metamask', 'subwallet', 'phantom', 'walletconnect'])
    expect(walletLabels.okx).toBe('OKX Wallet')
    expect(walletLabels.metamask).toBe('MetaMask')
  })

  it('checks expected BNB testnet chain id', () => {
    expect(isExpectedChain(97)).toBe(true)
    expect(isExpectedChain(56)).toBe(false)
    expect(isExpectedChain(undefined)).toBe(false)
  })
})
