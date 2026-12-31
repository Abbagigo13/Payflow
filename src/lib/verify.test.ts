import { describe, expect, it } from 'vitest'
import type { PublicClient } from 'viem'
import {
  ACL_ADDRESS,
  buildRunHandles,
  classifyAddress,
  fetchRunLogs,
  isRangeLimitError,
  mapAccessResults,
  mapDecryptError,
  parseRunParam,
  shortHandle,
  summarizeAccess,
  type RunRecipient,
} from './verify'

const ADMIN = '0x2a9dda16f68c4e67a4a889b662be682c2e784454'
const CONTRACT = '0xa74f431270ca7472192b92d0581bb36a95af717c'
const ALICE = '0x1111111111111111111111111111111111111111'
const BOB = '0x2222222222222222222222222222222222222222'
const OUTSIDER = '0x3333333333333333333333333333333333333333'
const h = (n: number) => `0x${n.toString(16).padStart(64, '0')}` as `0x${string}`
const ZERO = h(0)

const recipients: RunRecipient[] = [
  { address: ALICE, claimed: false, handle: h(1) },
  { address: BOB, claimed: true, handle: h(2) },
]
const snapshot = { administrator: ADMIN as `0x${string}`, recipients }
const handles = buildRunHandles({ recipients, total: h(3), fundedFlag: h(4), unclaimed: ZERO })

function aclAnswers(entries: Array<[`0x${string}`, boolean]>) {
  return new Map(entries.map(([handle, value]) => [handle.toLowerCase(), value]))
}

describe('parseRunParam', () => {
  it('reads a run id from the query string', () => {
    expect(parseRunParam('?run=0')).toBe(0)
    expect(parseRunParam('?run=12')).toBe(12)
  })
  it('rejects missing or malformed values', () => {
    expect(parseRunParam('')).toBeNull()
    expect(parseRunParam('?run=-1')).toBeNull()
    expect(parseRunParam('?run=abc')).toBeNull()
    expect(parseRunParam('?run=1.5')).toBeNull()
  })
})

describe('ACL address', () => {
  it('comes from the SDK chain definition', () => {
    expect(ACL_ADDRESS).toMatch(/^0x[0-9a-fA-F]{40}$/)
  })
})

describe('buildRunHandles', () => {
  it('lists one handle per payment plus total, funded flag and unclaimed', () => {
    expect(handles.map((item) => item.kind)).toEqual(['payment', 'payment', 'total', 'fundedFlag', 'unclaimed'])
  })
})

describe('classifyAddress', () => {
  it('tells apart the contract, administrator, recipients and others', () => {
    expect(classifyAddress(CONTRACT, snapshot, CONTRACT)).toBe('contract')
    expect(classifyAddress(ADMIN.toUpperCase().replace('0X', '0x'), snapshot, CONTRACT)).toBe('administrator')
    expect(classifyAddress(ALICE, snapshot, CONTRACT)).toBe('recipient')
    expect(classifyAddress(OUTSIDER, snapshot, CONTRACT)).toBe('other')
  })
})

describe('mapAccessResults', () => {
  it('marks a recipient as able to decrypt only their own payment', () => {
    const answers = aclAnswers([[h(1), true], [h(2), false], [h(3), false], [h(4), false]])
    const rows = mapAccessResults(handles, answers, 'recipient', ALICE)
    expect(rows.map((row) => row.state)).toEqual(['can', 'cannot', 'cannot', 'cannot', 'unset'])
    expect(rows.filter((row) => row.state !== 'unset').every((row) => row.matchesDesign)).toBe(true)
  })

  it('marks an outsider as unable to decrypt anything', () => {
    const rows = mapAccessResults(handles, aclAnswers([]), 'other', OUTSIDER)
    expect(rows.filter((row) => row.state !== 'unset').every((row) => row.state === 'cannot' && row.matchesDesign)).toBe(true)
  })

  it('expects the administrator and contract to decrypt everything that is set', () => {
    const answers = aclAnswers([[h(1), true], [h(2), true], [h(3), true], [h(4), true]])
    expect(mapAccessResults(handles, answers, 'administrator', ADMIN).every((row) => row.state === 'unset' || row.matchesDesign)).toBe(true)
    expect(mapAccessResults(handles, answers, 'contract', CONTRACT).every((row) => row.state === 'unset' || row.matchesDesign)).toBe(true)
  })

  it('flags an answer that differs from the design', () => {
    const rows = mapAccessResults(handles, aclAnswers([[h(1), true]]), 'other', OUTSIDER)
    expect(rows[0].matchesDesign).toBe(false)
  })

  it('treats the zero handle as not set yet', () => {
    expect(mapAccessResults(handles, aclAnswers([]), 'other', OUTSIDER)[4].state).toBe('unset')
  })
})

describe('single-recipient aliasing', () => {
  it('lets a recipient decrypt a run total that is the same handle as their payment', () => {
    const single: RunRecipient[] = [{ address: ALICE, claimed: false, handle: h(1) }]
    const aliased = buildRunHandles({ recipients: single, total: h(1), fundedFlag: h(4), unclaimed: h(5) })
    const rows = mapAccessResults(aliased, aclAnswers([[h(1), true]]), 'recipient', ALICE)
    expect(rows.find((row) => row.id === 'total')?.state).toBe('can')
    expect(rows.every((row) => row.state === 'unset' || row.matchesDesign)).toBe(true)
  })
})

describe('summarizeAccess', () => {
  it('counts only set values', () => {
    const rows = mapAccessResults(handles, aclAnswers([[h(1), true]]), 'recipient', ALICE)
    expect(summarizeAccess(rows)).toBe('Can decrypt 1 of 4 encrypted values.')
  })
  it('handles a run with nothing set', () => {
    expect(summarizeAccess([])).toBe('No encrypted values are set for this run yet.')
  })
})

describe('mapDecryptError', () => {
  it('maps an ACL failure to a friendly unauthorized message', () => {
    const failure = mapDecryptError({ name: 'AclUserDecryptionError', message: 'wallet is not allowed' })
    expect(failure.kind).toBe('unauthorized')
    expect(failure.message).toBe('This wallet is not authorized to decrypt this payment.')
  })
  it('finds the cause inside a wrapped error', () => {
    expect(mapDecryptError({ message: 'failed', cause: { name: 'AclUserDecryptionError' } }).kind).toBe('unauthorized')
  })
  it('maps a rejected signature', () => {
    expect(mapDecryptError({ code: 4001, message: 'User rejected the request.' }).kind).toBe('rejected')
  })
  it('maps relayer problems and unknown errors without throwing', () => {
    expect(mapDecryptError(new Error('Failed to fetch')).kind).toBe('network')
    expect(mapDecryptError(undefined).kind).toBe('unknown')
    expect(mapDecryptError('boom').kind).toBe('unknown')
  })
})

describe('shortHandle', () => {
  it('shortens long handles', () => {
    expect(shortHandle(h(255))).toMatch(/^0x[0-9a-f]{8}…[0-9a-f]{6}$/)
  })
})

describe('isRangeLimitError', () => {
  it('spots range and result limits', () => {
    expect(isRangeLimitError(new Error('block range too large, max 5000'))).toBe(true)
    expect(isRangeLimitError(new Error('query returned more than 10000 results'))).toBe(true)
    expect(isRangeLimitError(new Error('query exceeds max block range 10000'))).toBe(true)
    expect(isRangeLimitError(new Error('Log response size exceeded. Use a 2K block range'))).toBe(true)
  })
  it('does not treat pruned history or network errors as range limits', () => {
    expect(isRangeLimitError(new Error('pruned history unavailable'))).toBe(false)
    expect(isRangeLimitError(new Error('Failed to fetch'))).toBe(false)
    expect(isRangeLimitError(new Error('limit exceeded'))).toBe(false)
  })
})

describe('fetchRunLogs', () => {
  const topic = `0x${'0'.padStart(64, '0')}` as `0x${string}`
  const address = '0xa74f431270ca7472192b92d0581bb36a95af717c' as const
  function clientWith(limit: bigint, calls: Array<[bigint, bigint]>) {
    return {
      request: async ({ params }: { params: Array<{ fromBlock: `0x${string}`; toBlock: `0x${string}` }> }) => {
        const from = BigInt(params[0].fromBlock)
        const to = BigInt(params[0].toBlock)
        calls.push([from, to])
        if (to - from + 1n > limit) throw new Error('block range too large')
        return []
      },
    } as unknown as PublicClient
  }

  it('splits a range the node refuses and covers every block once', async () => {
    const calls: Array<[bigint, bigint]> = []
    await fetchRunLogs([clientWith(5000n, calls)], address, topic, 0n, 19_999n)
    const accepted = calls.filter(([from, to]) => to - from + 1n <= 5000n).sort((a, b) => Number(a[0] - b[0]))
    expect(accepted[0][0]).toBe(0n)
    expect(accepted[accepted.length - 1][1]).toBe(19_999n)
    for (let i = 1; i < accepted.length; i++) expect(accepted[i][0]).toBe(accepted[i - 1][1] + 1n)
  })

  it('gives up on errors that a smaller range cannot fix', async () => {
    const failing = { request: async () => { throw new Error('pruned history unavailable') } } as unknown as PublicClient
    await expect(fetchRunLogs([failing], address, topic, 0n, 49_999n)).rejects.toThrow('pruned')
  })

  it('falls back to the next client when one cannot answer', async () => {
    const bad = { request: async () => { throw new Error('pruned history unavailable') } } as unknown as PublicClient
    const calls: Array<[bigint, bigint]> = []
    const logs = await fetchRunLogs([bad, clientWith(50_000n, calls)], address, topic, 0n, 49_999n)
    expect(logs).toEqual([])
    expect(calls.length).toBe(1)
  })
})
