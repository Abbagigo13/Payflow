import { describe, expect, it } from 'vitest'
import { errorMessage } from './display'
import { isNetworkUnreachable, NETWORK_UNREACHABLE_MESSAGE } from './network'
import { withRetry } from './privatePayroll'

describe('isNetworkUnreachable', () => {
  it('recognizes DNS and fetch failures, also inside a wrapped cause', () => {
    expect(isNetworkUnreachable(new TypeError('Failed to fetch'))).toBe(true)
    expect(isNetworkUnreachable({ message: 'HTTP request failed', cause: { message: 'net::ERR_NAME_NOT_RESOLVED' } })).toBe(true)
    expect(isNetworkUnreachable('getaddrinfo ENOTFOUND bsc-testnet-rpc.publicnode.com')).toBe(true)
  })

  it('does not treat contract or RPC answers as network failures', () => {
    expect(isNetworkUnreachable(new Error('execution reverted: InvalidStatus'))).toBe(false)
    expect(isNetworkUnreachable({ code: 4444, message: 'pruned history unavailable' })).toBe(false)
    expect(isNetworkUnreachable(undefined)).toBe(false)
  })
})

describe('network failures fail fast', () => {
  it('does not retry when the network is unreachable', async () => {
    let calls = 0
    await expect(withRetry(async () => { calls += 1; throw new TypeError('Failed to fetch') }, 5)).rejects.toThrow()
    expect(calls).toBe(1)
  })

  it('still retries other errors', async () => {
    let calls = 0
    await expect(withRetry(async () => { calls += 1; throw new Error('busy') }, 2)).rejects.toThrow('busy')
    expect(calls).toBe(3)
  })

  it('shows a clear message instead of the raw fetch error', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe(NETWORK_UNREACHABLE_MESSAGE)
  })
})
