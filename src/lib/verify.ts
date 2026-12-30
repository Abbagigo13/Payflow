import type { Address, Hash, PublicClient } from 'viem'
import { bscTestnet as fhevmBscTestnet } from '@fhevm/sdk/chains'
import { privatePayrollAbi, deployBlock, mapWithConcurrency, withRetry, type OnChainRunStatus } from './privatePayroll'
import { isZeroHandle } from './testTokens'

/** Zama's ACL contract for BNB testnet, read from the SDK chain definition (never copied by hand). */
export const ACL_ADDRESS = fhevmBscTestnet.fhevm.contracts.acl.address as Address

const aclAbi = [
  {
    type: 'function',
    name: 'persistAllowed',
    stateMutability: 'view',
    inputs: [{ name: 'handle', type: 'bytes32' }, { name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
  },
] as const

export type HandleKind = 'payment' | 'total' | 'fundedFlag' | 'unclaimed'
export type Role = 'administrator' | 'contract' | 'recipient' | 'other'

export type RunHandle = {
  id: string
  kind: HandleKind
  label: string
  handle: `0x${string}`
  recipient?: Address
}

export type RunRecipient = { address: Address; claimed: boolean; handle: `0x${string}` }

export type RunSnapshot = {
  runId: number
  status: OnChainRunStatus
  createdAt: number
  recipientCount: number
  claimedCount: number
  claimDeadline: number
  fundingSubmitted: boolean
  administrator: Address
  recipients: RunRecipient[]
  handles: RunHandle[]
}

const STATUS_NAMES: OnChainRunStatus[] = ['Draft', 'Approved', 'Funded', 'Completed', 'Cancelled', 'Expired']

/** Parses `?run=3`. Returns null for anything that is not a non-negative integer. */
export function parseRunParam(search: string): number | null {
  const value = new URLSearchParams(search).get('run')
  if (value === null || !/^\d{1,9}$/.test(value)) return null
  return Number(value)
}

export function shortHandle(handle: string): string {
  return handle.length > 18 ? `${handle.slice(0, 10)}…${handle.slice(-6)}` : handle
}

/** Builds the list of encrypted handles that belong to a run. */
export function buildRunHandles(parts: {
  recipients: RunRecipient[]
  total: `0x${string}`
  fundedFlag: `0x${string}`
  unclaimed: `0x${string}`
}): RunHandle[] {
  return [
    ...parts.recipients.map((recipient, index): RunHandle => ({
      id: `payment-${recipient.address}`,
      kind: 'payment',
      label: `Payment ${index + 1}`,
      handle: recipient.handle,
      recipient: recipient.address,
    })),
    { id: 'total', kind: 'total', label: 'Run total', handle: parts.total },
    { id: 'fundedFlag', kind: 'fundedFlag', label: 'Funded flag', handle: parts.fundedFlag },
    { id: 'unclaimed', kind: 'unclaimed', label: 'Unclaimed amount', handle: parts.unclaimed },
  ]
}

export async function readRunSnapshot(publicClient: PublicClient, contractAddress: Address, runId: number): Promise<RunSnapshot> {
  const read = <T,>(functionName: string, args: readonly unknown[] = []) =>
    withRetry(() => publicClient.readContract({ address: contractAddress, abi: privatePayrollAbi, functionName, args } as never) as Promise<T>)

  const id = BigInt(runId)
  const [raw, addresses, deadline, fundingSubmitted, administrator, total, fundedFlag, unclaimed] = await Promise.all([
    read<{ status: number; createdAt: bigint; recipientCount: number; claimedCount: number }>('getPayrollRun', [id]),
    read<Address[]>('getRecipients', [id]),
    read<bigint>('getClaimDeadline', [id]),
    read<boolean>('isFundingSubmitted', [id]),
    read<Address>('administrator'),
    read<`0x${string}`>('getEncryptedTotal', [id]),
    read<`0x${string}`>('getFundedFlag', [id]),
    read<`0x${string}`>('getEncryptedUnclaimed', [id]),
  ])

  const recipients = await mapWithConcurrency(addresses, 4, async (address): Promise<RunRecipient> => {
    const [handle, claimed] = await Promise.all([
      read<`0x${string}`>('getEncryptedPayment', [id, address]),
      read<boolean>('hasClaimed', [id, address]),
    ])
    return { address, claimed, handle }
  })

  return {
    runId,
    status: STATUS_NAMES[raw.status] ?? 'Draft',
    createdAt: Number(raw.createdAt),
    recipientCount: Number(raw.recipientCount),
    claimedCount: Number(raw.claimedCount),
    claimDeadline: Number(deadline),
    fundingSubmitted,
    administrator,
    recipients,
    handles: buildRunHandles({ recipients, total, fundedFlag, unclaimed }),
  }
}

/* ---------- Access checker ---------- */

export function classifyAddress(account: string, snapshot: Pick<RunSnapshot, 'administrator' | 'recipients'>, contractAddress: string): Role {
  const lower = account.toLowerCase()
  if (lower === contractAddress.toLowerCase()) return 'contract'
  if (lower === snapshot.administrator.toLowerCase()) return 'administrator'
  if (snapshot.recipients.some((recipient) => recipient.address.toLowerCase() === lower)) return 'recipient'
  return 'other'
}

/**
 * What the contract is designed to allow for this handle and role.
 * `ownHandles` are the payment handles that belong to `account`: in a run with a single payment the run total is
 * the very same encrypted value as that payment, so its recipient can decrypt it too.
 */
export function expectedAccess(handle: RunHandle, role: Role, account: string, ownHandles: ReadonlySet<string> = new Set()): boolean {
  if (role === 'contract' || role === 'administrator') return true
  if (role === 'recipient') {
    if (handle.kind === 'payment') return handle.recipient?.toLowerCase() === account.toLowerCase()
    return ownHandles.has(handle.handle.toLowerCase())
  }
  return false
}

export type AccessState = 'can' | 'cannot' | 'unset'

export type AccessRow = {
  id: string
  label: string
  handle: `0x${string}`
  state: AccessState
  /** True when the live ACL answer equals what the contract is designed to allow. Undefined for unset handles. */
  matchesDesign?: boolean
}

/** Pure mapping from raw ACL answers to display rows. */
export function mapAccessResults(handles: RunHandle[], allowed: Map<string, boolean>, role: Role, account: string): AccessRow[] {
  const ownHandles = new Set(
    handles
      .filter((item) => item.kind === 'payment' && item.recipient?.toLowerCase() === account.toLowerCase())
      .map((item) => item.handle.toLowerCase()),
  )
  return handles.map((item) => {
    if (isZeroHandle(item.handle)) return { id: item.id, label: item.label, handle: item.handle, state: 'unset' }
    const isAllowed = allowed.get(item.handle.toLowerCase()) === true
    return {
      id: item.id,
      label: item.label,
      handle: item.handle,
      state: isAllowed ? 'can' : 'cannot',
      matchesDesign: isAllowed === expectedAccess(item, role, account, ownHandles),
    }
  })
}

export function summarizeAccess(rows: AccessRow[]): string {
  const set = rows.filter((row) => row.state !== 'unset')
  const can = set.filter((row) => row.state === 'can').length
  if (set.length === 0) return 'No encrypted values are set for this run yet.'
  return `Can decrypt ${can} of ${set.length} encrypted values.`
}

export async function readAccess(publicClient: PublicClient, account: Address, handles: RunHandle[]): Promise<Map<string, boolean>> {
  const result = new Map<string, boolean>()
  const unique = [...new Set(handles.filter((item) => !isZeroHandle(item.handle)).map((item) => item.handle.toLowerCase()))]
  await mapWithConcurrency(unique, 4, async (handle) => {
    const allowed = await withRetry(() => publicClient.readContract({
      address: ACL_ADDRESS,
      abi: aclAbi,
      functionName: 'persistAllowed',
      args: [handle as `0x${string}`, account],
    }))
    result.set(handle, allowed)
  })
  return result
}

/** A throwaway address for the "random address" preset. Not a funded account and never signs anything. */
export function randomAddress(): Address {
  const bytes = new Uint8Array(20)
  crypto.getRandomValues(bytes)
  return `0x${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}` as Address
}

/* ---------- Unauthorized reveal ---------- */

export type DecryptFailure = { kind: 'unauthorized' | 'rejected' | 'network' | 'unknown'; message: string }

function errorText(error: unknown, depth = 0): string {
  if (depth > 4 || error === null || error === undefined) return ''
  if (typeof error === 'string') return error
  if (typeof error !== 'object') return String(error)
  const record = error as { name?: unknown; message?: unknown; shortMessage?: unknown; cause?: unknown }
  return [record.name, record.shortMessage, record.message, errorText(record.cause, depth + 1)]
    .filter((part): part is string => typeof part === 'string')
    .join(' ')
}

/** Maps SDK, relayer and wallet errors to a friendly message. Never throws. */
export function mapDecryptError(error: unknown): DecryptFailure {
  const text = errorText(error)
  const code = (error as { code?: unknown } | null)?.code
  if (code === 4001 || /user rejected|user denied|rejected the request/i.test(text)) {
    return { kind: 'rejected', message: 'You rejected the signature request in your wallet. Nothing was decrypted.' }
  }
  if (/AclUserDecryptionError|not authorized|not allowed|unauthorized/i.test(text) || /\bACL\b/.test(text)) {
    return { kind: 'unauthorized', message: 'This wallet is not authorized to decrypt this payment.' }
  }
  if (/relayer|fetch|network|timeout|timed out|Failed to fetch/i.test(text)) {
    return { kind: 'network', message: 'The Zama relayer or the network did not respond. Try again in a moment.' }
  }
  return { kind: 'unknown', message: 'The reveal could not be completed. Check the access result next to this message.' }
}

/* ---------- Events ---------- */

export type RunEvent = {
  id: string
  eventName: string
  blockNumber: bigint
  logIndex: number
  txHash: Hash
  timestamp?: number
  recipient?: Address
}

const EVENT_WINDOW_BLOCKS = 2000n
const EVENT_MAX_WINDOWS = 300

/** Newest block whose timestamp is at or before `timestamp`, searched between `low` and `high`. */
async function blockAtOrBefore(clients: PublicClient[], timestamp: number, low: bigint, high: bigint): Promise<bigint> {
  let lo = low
  let hi = high
  while (lo < hi) {
    const mid = (lo + hi + 1n) / 2n
    const block = await withClients(clients, (client) => client.getBlock({ blockNumber: mid }))
    if (Number(block.timestamp) <= timestamp) lo = mid
    else hi = mid - 1n
  }
  return lo
}

export type EventScan = {
  events: RunEvent[]
  fromBlock: bigint
  toBlock: bigint
  /** True only when the scan reached the latest block and every block range was read. */
  complete: boolean
  /** Block ranges no RPC could serve. Public nodes prune old history, so this is usually an RPC limit. */
  failedRanges: number
}

/** Tries each client in turn and returns the first answer. Public nodes differ in how much history they keep. */
async function withClients<T>(clients: PublicClient[], fn: (client: PublicClient) => Promise<T>): Promise<T> {
  let lastError: unknown
  for (const client of clients) {
    try {
      return await withRetry(() => fn(client), 1)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}

/** Events of one run, scanned in bounded windows from the run's creation block. Never starts at block 0. */
export async function readRunEvents(
  publicClient: PublicClient | PublicClient[],
  contractAddress: Address,
  runId: number,
  createdAt: number,
  onProgress?: (scanned: number, total: number) => void,
  floorBlock?: bigint,
): Promise<EventScan> {
  const clients = Array.isArray(publicClient) ? publicClient : [publicClient]
  const latest = await withClients(clients, (client) => client.getBlockNumber())
  const floor = floorBlock ?? deployBlock()
  let start = floor
  if (createdAt > 0 && latest > floor) {
    try {
      start = await blockAtOrBefore(clients, createdAt, floor, latest)
    } catch {
      start = floor
    }
  }
  const fromBlock = start > 2000n ? start - 2000n : start

  const windows: Array<{ from: bigint; to: bigint }> = []
  for (let cursor = fromBlock; cursor <= latest && windows.length < EVENT_MAX_WINDOWS; cursor += EVENT_WINDOW_BLOCKS) {
    const to = cursor + EVENT_WINDOW_BLOCKS - 1n
    windows.push({ from: cursor, to: to > latest ? latest : to })
  }
  const reachedLatest = windows.length === 0 || windows[windows.length - 1].to >= latest

  let done = 0
  let failedRanges = 0
  type RawLog = { eventName: string; args: { runId?: bigint; recipient?: Address }; blockNumber: bigint; logIndex: number; transactionHash: Hash }
  const batches = await mapWithConcurrency(windows, 4, async (range): Promise<RawLog[]> => {
    try {
      const logs = await withClients(clients, (client) => client.getContractEvents({
        address: contractAddress,
        abi: privatePayrollAbi,
        fromBlock: range.from,
        toBlock: range.to,
      }))
      // Every payroll event carries the run id; keep only this run's events.
      return (logs as unknown as RawLog[]).filter((log) => log.args.runId === BigInt(runId))
    } catch {
      failedRanges += 1
      return []
    } finally {
      done += 1
      onProgress?.(done, windows.length)
    }
  })

  const logs = batches.flat().sort((a, b) => Number(a.blockNumber - b.blockNumber) || a.logIndex - b.logIndex)
  const blockNumbers = [...new Set(logs.map((log) => log.blockNumber))]
  const timestamps = new Map<bigint, number>()
  await mapWithConcurrency(blockNumbers, 4, async (blockNumber) => {
    try {
      const block = await withClients(clients, (client) => client.getBlock({ blockNumber }))
      timestamps.set(blockNumber, Number(block.timestamp))
    } catch {
      /* a missing timestamp only hides the time column */
    }
  })

  return {
    events: logs.map((log) => ({
      id: `${log.transactionHash}-${log.logIndex}`,
      eventName: log.eventName,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
      txHash: log.transactionHash,
      timestamp: timestamps.get(log.blockNumber),
      recipient: log.args.recipient,
    })),
    fromBlock,
    toBlock: latest,
    complete: reachedLatest && failedRanges === 0,
    failedRanges,
  }
}
