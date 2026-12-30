import type { AccessRow, Role } from './verify'
import { eventLabel } from './eventLabels'

export type EvidenceEvent = {
  eventName: string
  blockNumber: bigint
  txHash: string
  timestamp?: number
}

export type EvidenceAccessCheck = { label: string; address: string; role: Role; rows: AccessRow[] }

export type EvidenceInput = {
  generatedAt: string
  explorerBase: string
  contractAddress: string
  tokenAddress: string
  runId: number
  status: string
  recipientCount: number
  claimedCount: number
  fundingSubmitted: boolean
  claimDeadline: number
  events: EvidenceEvent[]
  /** Block ranges no RPC could serve. When above 0 the event list may be missing entries. */
  failedRanges?: number
  recipients: Array<{ address: string; claimed: boolean; handle: string }>
  checks: EvidenceAccessCheck[]
}

function cell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

/** Markdown evidence file for one run. Public data only: no amounts, no secrets. */
export function formatEvidence(input: EvidenceInput): string {
  const { explorerBase: base } = input
  const lines: string[] = []
  lines.push(`# PayFlow Private: evidence for run ${input.runId}`, '')
  lines.push(`Generated: ${input.generatedAt}`, '')
  lines.push('Everything below was read from BNB Smart Chain testnet. No payment amounts appear because none are public.', '')
  lines.push('## Contracts', '')
  lines.push(`- Payroll contract: [${input.contractAddress}](${base}/address/${input.contractAddress})`)
  lines.push(`- Confidential token (cUSDCMock): [${input.tokenAddress}](${base}/address/${input.tokenAddress})`, '')
  lines.push('## Run', '')
  lines.push(`- Status: ${input.status}`)
  lines.push(`- Recipients: ${input.recipientCount}`)
  lines.push(`- Claimed: ${input.claimedCount} of ${input.recipientCount}`)
  lines.push(`- Funding submitted: ${input.fundingSubmitted ? 'yes' : 'no'}`)
  lines.push(`- Claim deadline: ${input.claimDeadline > 0 ? new Date(input.claimDeadline * 1000).toISOString() : 'claims not open'}`, '')
  lines.push('## Events', '')
  if (input.failedRanges && input.failedRanges > 0) {
    lines.push(`> Warning: ${input.failedRanges} block range(s) could not be read because the RPC no longer serves that history. The list below may be missing events. Re-run with an archive-capable RPC in VITE_BNB_TESTNET_RPC_URL.`, '')
  }
  if (input.events.length === 0) {
    lines.push('No events were found in the scanned range.', '')
  } else {
    lines.push('| Event | Block | Time (UTC) | Transaction |', '| --- | --- | --- | --- |')
    for (const item of input.events) {
      const time = item.timestamp ? new Date(item.timestamp * 1000).toISOString() : 'unknown'
      lines.push(`| ${cell(eventLabel(item.eventName).title)} | ${item.blockNumber} | ${time} | [${item.txHash}](${base}/tx/${item.txHash}) |`)
    }
    lines.push('')
  }
  lines.push('## Encrypted payment handles', '')
  if (input.recipients.length === 0) {
    lines.push('This run has no recipients.', '')
  } else {
    lines.push('| Recipient | Claimed | Payment handle |', '| --- | --- | --- |')
    for (const recipient of input.recipients) {
      lines.push(`| [${recipient.address}](${base}/address/${recipient.address}) | ${recipient.claimed} | \`${recipient.handle}\` |`)
    }
    lines.push('')
  }
  lines.push('## Access checks (Zama ACL `persistAllowed`)', '')
  for (const check of input.checks) {
    lines.push(`### ${cell(check.label)} (${check.role}): \`${check.address}\``, '')
    lines.push('| Encrypted value | Result | Matches design |', '| --- | --- | --- |')
    for (const row of check.rows) {
      const result = row.state === 'can' ? 'can decrypt' : row.state === 'cannot' ? 'cannot decrypt' : 'not set yet'
      const matches = row.matchesDesign === undefined ? 'n/a' : row.matchesDesign ? 'yes' : 'NO'
      lines.push(`| ${cell(row.label)} | ${result} | ${matches} |`)
    }
    lines.push('')
  }
  return lines.join('\n')
}
