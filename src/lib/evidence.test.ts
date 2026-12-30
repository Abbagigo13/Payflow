import { describe, expect, it } from 'vitest'
import { formatEvidence, type EvidenceInput } from './evidence'

const base: EvidenceInput = {
  generatedAt: '2026-12-30T10:00:00.000Z',
  explorerBase: 'https://testnet.bscscan.com',
  contractAddress: '0xa74f431270ca7472192b92d0581bb36a95af717c',
  tokenAddress: '0xbD875FBC6048461f703691793049Da082CeF9e78',
  runId: 0,
  status: 'Funded',
  recipientCount: 1,
  claimedCount: 0,
  fundingSubmitted: true,
  claimDeadline: 1_800_000_000,
  events: [{ eventName: 'FundingSubmitted', blockNumber: 151290300n, txHash: '0xabc', timestamp: 1_790_000_000 }],
  recipients: [{ address: '0x1111111111111111111111111111111111111111', claimed: false, handle: '0xdead' }],
  checks: [{
    label: 'Random address',
    address: '0x3333333333333333333333333333333333333333',
    role: 'other',
    rows: [{ id: 'total', label: 'Run total', handle: '0x01', state: 'cannot', matchesDesign: true }],
  }],
}

describe('formatEvidence', () => {
  it('writes addresses, events with explorer links and handles', () => {
    const text = formatEvidence(base)
    expect(text).toContain('# PayFlow Private: evidence for run 0')
    expect(text).toContain('https://testnet.bscscan.com/address/0xa74f431270ca7472192b92d0581bb36a95af717c')
    expect(text).toContain('Funding submitted | 151290300 |')
    expect(text).toContain('https://testnet.bscscan.com/tx/0xabc')
    expect(text).toContain('`0xdead`')
  })

  it('reports ACL results and whether they match the design', () => {
    const text = formatEvidence(base)
    expect(text).toContain('| Run total | cannot decrypt | yes |')
  })

  it('handles an empty run and unknown deadlines', () => {
    const text = formatEvidence({ ...base, events: [], recipients: [], claimDeadline: 0, checks: [] })
    expect(text).toContain('No events were found')
    expect(text).toContain('This run has no recipients.')
    expect(text).toContain('claims not open')
  })

  it('warns when part of the event history could not be read', () => {
    expect(formatEvidence({ ...base, failedRanges: 3 })).toContain('3 block range(s) could not be read')
    expect(formatEvidence({ ...base, failedRanges: 0 })).not.toContain('Warning')
  })

  it('escapes table separators in labels', () => {
    const text = formatEvidence({ ...base, checks: [{ ...base.checks[0], rows: [{ id: 'x', label: 'a|b', handle: '0x01', state: 'unset' }] }] })
    expect(text).toContain('a\\|b')
  })
})
