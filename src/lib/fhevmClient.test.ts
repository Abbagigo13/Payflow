import { describe, expect, it } from 'vitest'
import { DECRYPTION_PERMIT_SECONDS, getKeyVerificationRpcUrls } from './fhevmClient'

describe('getKeyVerificationRpcUrls', () => {
  it('returns the default Sepolia endpoints when nothing is configured', () => {
    const urls = getKeyVerificationRpcUrls()
    expect(urls.length).toBeGreaterThanOrEqual(2)
    expect(urls.every((url) => url.startsWith('https://'))).toBe(true)
  })

  it('puts a custom endpoint first and keeps the defaults as fallbacks', () => {
    const urls = getKeyVerificationRpcUrls('  https://example.test/sepolia  ')
    expect(urls[0]).toBe('https://example.test/sepolia')
    expect(urls.length).toBe(getKeyVerificationRpcUrls().length + 1)
  })

  it('ignores blank values and removes duplicates', () => {
    expect(getKeyVerificationRpcUrls('   ')).toEqual(getKeyVerificationRpcUrls())
    const first = getKeyVerificationRpcUrls()[0]
    expect(getKeyVerificationRpcUrls(first)).toEqual(getKeyVerificationRpcUrls())
  })
})

describe('DECRYPTION_PERMIT_SECONDS', () => {
  it('is a whole number of days, as the FHEVM SDK requires', () => {
    expect(DECRYPTION_PERMIT_SECONDS).toBeGreaterThan(0)
    expect(DECRYPTION_PERMIT_SECONDS % 86_400).toBe(0)
  })
})