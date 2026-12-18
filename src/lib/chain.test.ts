import { describe, expect, it } from 'vitest'
import { explorerAddressUrl, explorerTransactionUrl, isPayflowChain, payflowChainId, shortAddress } from './chain'

describe('chain helpers', () => {
  it('uses BNB testnet chain id 97', () => {
    expect(payflowChainId).toBe(97)
    expect(isPayflowChain(97)).toBe(true)
    expect(isPayflowChain(1)).toBe(false)
    expect(isPayflowChain(undefined)).toBe(false)
  })

  it('formats short addresses', () => {
    expect(shortAddress('0xA1B2C3D4E5F60718293A4B5C6D7E8F9012345678')).toBe('0xA1B2...5678')
  })

  it('builds explorer urls', () => {
    expect(explorerTransactionUrl('0xabc')).toBe('https://testnet.bscscan.com/tx/0xabc')
    expect(explorerAddressUrl('0xabc')).toBe('https://testnet.bscscan.com/address/0xabc')
  })
})
