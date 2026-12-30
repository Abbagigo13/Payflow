import { describe, expect, it } from 'vitest'
import { isExpectedChain, walletIdFromInfo, walletLabels } from './wallet'

describe('wallet helpers', () => {
  it('lists the curated wallet choices', () => {
    expect(Object.keys(walletLabels)).toEqual(['okx', 'metamask', 'rabby', 'subwallet', 'phantom', 'walletconnect'])
    expect(walletLabels.okx).toBe('OKX Wallet')
    expect(walletLabels.metamask).toBe('MetaMask')
  })

  it('recognizes Rabby and other EIP-6963 wallets', () => {
    expect(walletIdFromInfo({ rdns: 'io.rabby', name: 'Rabby Wallet' })).toBe('rabby')
    expect(walletIdFromInfo({ rdns: 'io.metamask', name: 'MetaMask' })).toBe('metamask')
    expect(walletIdFromInfo({ rdns: 'com.okex.wallet', name: 'OKX Wallet' })).toBe('okx')
    expect(walletIdFromInfo({ rdns: 'app.phantom', name: 'Phantom' })).toBe('phantom')
    expect(walletIdFromInfo({ rdns: 'com.coinbase.wallet', name: 'Coinbase Wallet' })).toBe('eip6963:com.coinbase.wallet')
  })

  it('checks expected BNB testnet chain id', () => {
    expect(isExpectedChain(97)).toBe(true)
    expect(isExpectedChain(56)).toBe(false)
    expect(isExpectedChain(undefined)).toBe(false)
  })
})
