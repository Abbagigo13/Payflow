import {
  keccak256,
  toHex,
  type Address,
  type Hash,
  type PublicClient,
  type WalletClient,
} from 'viem'
import { bscTestnet } from 'viem/chains'
import { initFhevmRuntime, setFhevmRuntimeConfig } from '@fhevm/sdk/viem'
import { signDecryptionPermit } from '@fhevm/sdk/actions/chain'
import { shortAddress } from './chain'
import { bufferedGas, GAS_FLOORS } from './gas'
import { eventLabel } from './eventLabels'
import { isNetworkUnreachable } from './network'
import { createPayflowFhevmClient, DECRYPTION_PERMIT_SECONDS } from './fhevmClient'
import { isZeroHandle, NO_TOKEN_BALANCE_MESSAGE } from './testTokens'

export const confidentialTokenAbi = [
  {
    type: 'function',
    name: 'isOperator',
    stateMutability: 'view',
    inputs: [{ name: 'holder', type: 'address' }, { name: 'spender', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'setOperator',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'operator', type: 'address' },
      { name: 'until', type: 'uint48' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'confidentialBalanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'bytes32' }],
  },
] as const

export const privatePayrollAbi = [
  { type: 'function', name: 'administrator', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address' }] },
  { type: 'function', name: 'confidentialToken', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address' }] },
  { type: 'function', name: 'nextRunId', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'createPayrollRun', stateMutability: 'nonpayable', inputs: [], outputs: [{ name: 'runId', type: 'uint256' }] },
  { type: 'function', name: 'addPayment', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }, { name: 'recipient', type: 'address' }, { name: 'encryptedAmount', type: 'bytes32' }, { name: 'inputProof', type: 'bytes' }], outputs: [] },
  { type: 'function', name: 'approvePayrollRun', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'fundPayrollRun', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }, { name: 'fundingReference', type: 'bytes32' }], outputs: [] },
  { type: 'function', name: 'openClaims', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'isFundingSubmitted', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] },
  { type: 'function', name: 'claim', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'cancelPayrollRun', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'reclaimUnclaimed', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'CLAIM_WINDOW', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint64' }] },
  {
    type: 'function',
    name: 'getPayrollRun',
    stateMutability: 'view',
    inputs: [{ name: 'runId', type: 'uint256' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'status', type: 'uint8' },
          { name: 'createdAt', type: 'uint64' },
          { name: 'recipientCount', type: 'uint32' },
          { name: 'claimedCount', type: 'uint32' },
        ],
      },
    ],
  },
  { type: 'function', name: 'getRecipients', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [{ name: '', type: 'address[]' }] },
  { type: 'function', name: 'getClaimDeadline', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [{ name: '', type: 'uint64' }] },
  { type: 'function', name: 'getEncryptedPayment', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }, { name: 'recipient', type: 'address' }], outputs: [{ name: '', type: 'bytes32' }] },
  { type: 'function', name: 'getEncryptedTotal', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [{ name: '', type: 'bytes32' }] },
  { type: 'function', name: 'getEncryptedUnclaimed', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [{ name: '', type: 'bytes32' }] },
  { type: 'function', name: 'getFundedFlag', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [{ name: '', type: 'bytes32' }] },
  { type: 'function', name: 'hasClaimed', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }, { name: 'recipient', type: 'address' }], outputs: [{ name: '', type: 'bool' }] },
  { type: 'event', name: 'PayrollRunCreated', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: false, name: 'createdAt', type: 'uint64' }] },
  { type: 'event', name: 'PaymentAdded', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: true, name: 'recipient', type: 'address' }] },
  { type: 'event', name: 'PayrollRunApproved', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }] },
  { type: 'event', name: 'FundingSubmitted', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: true, name: 'fundingReference', type: 'bytes32' }] },
  { type: 'event', name: 'PayrollRunFunded', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: true, name: 'fundingReference', type: 'bytes32' }] },
  { type: 'event', name: 'PaymentClaimed', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: true, name: 'recipient', type: 'address' }] },
  { type: 'event', name: 'PayrollRunCompleted', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }] },
  { type: 'event', name: 'PayrollRunCancelled', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }] },
  { type: 'event', name: 'PayrollRunExpired', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }] },
  { type: 'error', name: 'ClaimWindowClosed', inputs: [] },
  { type: 'error', name: 'ClaimWindowOpen', inputs: [] },
  { type: 'error', name: 'FundingNotSubmitted', inputs: [] },
  { type: 'error', name: 'NotAdministrator', inputs: [] },
  { type: 'error', name: 'InvalidStatus', inputs: [] },
  { type: 'error', name: 'AlreadyClaimed', inputs: [] },
  { type: 'error', name: 'UnknownPayment', inputs: [] },
  { type: 'error', name: 'DuplicateRecipient', inputs: [] },
] as const

export type OnChainRunStatus = 'Draft' | 'Approved' | 'Funded' | 'Completed' | 'Cancelled' | 'Expired'

const statusNames: OnChainRunStatus[] = ['Draft', 'Approved', 'Funded', 'Completed', 'Cancelled', 'Expired']

export type OnChainPayrollRun = {
  runId: number
  status: OnChainRunStatus
  createdAt: number
  recipientCount: number
  claimedCount: number
  claimDeadline: number
  recipients: Address[]
}

export type OnChainRecipientPayment = {
  runId: number
  recipient: Address
  status: OnChainRunStatus
  claimed: boolean
  createdAt: number
  recipientCount: number
  claimedCount: number
  claimDeadline: number
}

export type OnChainActivity = {
  id: string
  runId: number
  eventName: string
  title: string
  detail: string
  time: string
  icon: 'funded' | 'claimed' | 'approved'
  txHash: Hash
}

export function hasConfiguredPayrollAddress(): boolean {
  return Boolean(import.meta.env?.VITE_PAYFLOW_PAYROLL_ADDRESS)
}

export function payrollContractAddress(): Address | undefined {
  const value = import.meta.env?.VITE_PAYFLOW_PAYROLL_ADDRESS
  return value ? value as Address : undefined
}

type RawRun = {
  status: number
  createdAt: bigint
  recipientCount: number
  claimedCount: number
}

function toRun(runId: number, raw: RawRun, recipients: Address[], claimDeadline: number): OnChainPayrollRun {
  return {
    runId,
    status: statusNames[raw.status] ?? 'Draft',
    createdAt: Number(raw.createdAt),
    recipientCount: Number(raw.recipientCount),
    claimedCount: Number(raw.claimedCount),
    claimDeadline,
    recipients,
  }
}

export async function readPayrollAdministrator(publicClient: PublicClient, contractAddress: Address): Promise<Address> {
  return publicClient.readContract({
    address: contractAddress,
    abi: privatePayrollAbi,
    functionName: 'administrator',
  }) as Promise<Address>
}

export async function readOnChainRun(publicClient: PublicClient, contractAddress: Address, runId: number): Promise<OnChainPayrollRun> {
  const [raw, recipients, deadline] = await Promise.all([
    publicClient.readContract({
      address: contractAddress,
      abi: privatePayrollAbi,
      functionName: 'getPayrollRun',
      args: [BigInt(runId)],
    }) as Promise<RawRun>,
    publicClient.readContract({
      address: contractAddress,
      abi: privatePayrollAbi,
      functionName: 'getRecipients',
      args: [BigInt(runId)],
    }) as Promise<Address[]>,
    publicClient.readContract({
      address: contractAddress,
      abi: privatePayrollAbi,
      functionName: 'getClaimDeadline',
      args: [BigInt(runId)],
    }) as Promise<bigint>,
  ])
  return toRun(runId, raw, recipients, Number(deadline))
}

export async function readOnChainRuns(publicClient: PublicClient, contractAddress: Address): Promise<OnChainPayrollRun[]> {
  const nextRunId = await publicClient.readContract({
    address: contractAddress,
    abi: privatePayrollAbi,
    functionName: 'nextRunId',
  }) as bigint
  const count = Number(nextRunId)
  if (count === 0) return []
  const runs = await Promise.all(
    Array.from({ length: count }, (_, runId) => readOnChainRun(publicClient, contractAddress, runId)),
  )
  return runs.reverse()
}

export async function readOnChainRecipientPayments(
  publicClient: PublicClient,
  contractAddress: Address,
  recipient: Address,
): Promise<OnChainRecipientPayment[]> {
  const runs = await readOnChainRuns(publicClient, contractAddress)
  const matches = runs.filter((run) =>
    run.recipients.some((address) => address.toLowerCase() === recipient.toLowerCase()),
  )
  const payments = await Promise.all(matches.map(async (run) => {
    const claimed = await publicClient.readContract({
      address: contractAddress,
      abi: privatePayrollAbi,
      functionName: 'hasClaimed',
      args: [BigInt(run.runId), recipient],
    }) as boolean
    return {
      runId: run.runId,
      recipient,
      status: run.status,
      claimed,
      createdAt: run.createdAt,
      recipientCount: run.recipientCount,
      claimedCount: run.claimedCount,
      claimDeadline: run.claimDeadline,
    }
  }))
  return payments
}

export function deployBlock(): bigint {
  const raw = import.meta.env?.VITE_PAYFLOW_DEPLOY_BLOCK
  if (!raw) return 0n
  try {
    return BigInt(raw)
  } catch {
    return 0n
  }
}

function activityTime(timestamp: number | undefined, blockNumber: bigint): string {
  if (!timestamp) return `Block #${blockNumber}`
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - timestamp)
  if (diff < 60) return 'Just now'
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`
  return new Date(timestamp * 1000).toLocaleDateString('en-US', { month: 'short', day: '2-digit' })
}

const ACTIVITY_WINDOW_BLOCKS = 2000n
const ACTIVITY_MAX_WINDOWS = 40
const ACTIVITY_MAX_EVENTS = 25
const RPC_CONCURRENCY = 4
const RPC_RETRIES = 2
const RPC_RETRY_DELAY_MS = 300

type ActivityLog = {
  eventName: string
  args: Record<string, unknown>
  blockNumber: bigint
  logIndex: number
  transactionHash: Hash
}

export async function withRetry<T>(fn: () => Promise<T>, retries = RPC_RETRIES): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      // No internet or DNS: retrying only multiplies the failed requests.
      if (isNetworkUnreachable(error)) throw error
      if (attempt < retries) {
        await new Promise<void>((resolve) => setTimeout(resolve, RPC_RETRY_DELAY_MS * (attempt + 1)))
      }
    }
  }
  throw lastError
}

export async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let index = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const current = index++
      if (current >= items.length) return
      results[current] = await fn(items[current])
    }
  })
  await Promise.all(workers)
  return results
}

export async function readOnChainActivity(publicClient: PublicClient, contractAddress: Address): Promise<OnChainActivity[]> {
  const latest = await withRetry(() => publicClient.getBlockNumber())
  const deploy = deployBlock()
  if (latest < deploy) return []

  const windows: Array<{ fromBlock: bigint; toBlock: bigint }> = []
  let cursor = latest
  while (windows.length < ACTIVITY_MAX_WINDOWS && cursor >= deploy) {
    const candidateFrom = cursor >= ACTIVITY_WINDOW_BLOCKS - 1n ? cursor - (ACTIVITY_WINDOW_BLOCKS - 1n) : 0n
    const fromBlock = candidateFrom > deploy ? candidateFrom : deploy
    windows.push({ fromBlock, toBlock: cursor })
    if (fromBlock <= deploy) break
    cursor = fromBlock - 1n
  }

  const collected: ActivityLog[] = []
  for (let index = 0; index < windows.length; index += RPC_CONCURRENCY) {
    const batch = windows.slice(index, index + RPC_CONCURRENCY)
    const batchLogs = await Promise.all(batch.map((range) => withRetry(async () => {
      const logs = await publicClient.getContractEvents({
        address: contractAddress,
        abi: privatePayrollAbi,
        fromBlock: range.fromBlock,
        toBlock: range.toBlock,
      })
      return logs as unknown as ActivityLog[]
    })))
    for (const logs of batchLogs) collected.push(...logs)
    if (collected.length >= ACTIVITY_MAX_EVENTS) break
  }

  const recent = [...collected]
    .sort((a, b) => Number(b.blockNumber - a.blockNumber) || b.logIndex - a.logIndex)
    .slice(0, ACTIVITY_MAX_EVENTS)

  const blockNumbers = [...new Set(recent.map((log) => log.blockNumber))]
  const timestamps = new Map<bigint, number>()
  const blocks = await mapWithConcurrency(blockNumbers, RPC_CONCURRENCY, async (blockNumber) => {
    try {
      const block = await withRetry(() => publicClient.getBlock({ blockNumber }))
      return { blockNumber, timestamp: Number(block.timestamp) }
    } catch {
      return { blockNumber, timestamp: undefined }
    }
  })
  for (const block of blocks) {
    if (block.timestamp !== undefined) timestamps.set(block.blockNumber, block.timestamp)
  }

  return recent.map((raw) => {
    const runId = Number(raw.args.runId ?? 0)
    const recipient = raw.args.recipient as Address | undefined
    const label = eventLabel(raw.eventName)
    const title = label.title
    const icon: OnChainActivity['icon'] = label.icon
    const withRecipient = raw.eventName === 'PaymentAdded' || raw.eventName === 'PaymentClaimed'
    const detail = withRecipient
      ? `Run #${runId} · ${recipient ? shortAddress(recipient) : 'recipient'}`
      : `Run #${runId}`

    return {
      id: `${raw.transactionHash}-${raw.logIndex}`,
      runId,
      eventName: raw.eventName,
      title,
      detail,
      time: activityTime(timestamps.get(raw.blockNumber), raw.blockNumber),
      icon,
      txHash: raw.transactionHash,
    }
  })
}

export async function createPayrollRunOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  account: Address
}): Promise<Hash> {
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'createPayrollRun',
    args: [],
    account: params.account,
  })
  const gas_createPayrollRun = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'createPayrollRun',
      args: [],
      account: params.account,
    }),
    GAS_FLOORS.createPayrollRun,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'createPayrollRun',
    args: [],
    account: params.account,
    chain: bscTestnet,
    gas: gas_createPayrollRun,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Create payroll run transaction reverted')
  return hash
}

export async function addPaymentOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  recipient: Address
  amount: bigint
  account: Address
}): Promise<Hash> {
  await ensureFhevmRuntime()
  const fhevm = createPayflowFhevmClient(params.publicClient)
  const encrypted = await fhevm.encryptValue({
    value: { type: 'uint64', value: params.amount },
    contractAddress: params.contractAddress,
    userAddress: params.account,
  })
  const addArgs = [BigInt(params.runId), params.recipient, encrypted.encryptedValue as `0x${string}`, encrypted.inputProof] as const
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'addPayment',
    args: addArgs,
    account: params.account,
  })
  const gas_addPayment = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'addPayment',
      args: addArgs,
      account: params.account,
    }),
    GAS_FLOORS.addPayment,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'addPayment',
    args: addArgs,
    account: params.account,
    chain: bscTestnet,
    gas: gas_addPayment,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Add payment transaction reverted')
  return hash
}

export async function approvePayrollRunOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  account: Address
}): Promise<Hash> {
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'approvePayrollRun',
    args: [BigInt(params.runId)],
    account: params.account,
  })
  const gas_approvePayrollRun = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'approvePayrollRun',
      args: [BigInt(params.runId)],
      account: params.account,
    }),
    GAS_FLOORS.approvePayrollRun,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'approvePayrollRun',
    args: [BigInt(params.runId)],
    account: params.account,
    chain: bscTestnet,
    gas: gas_approvePayrollRun,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Approve payroll run transaction reverted')
  return hash
}

export async function cancelPayrollRunOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  account: Address
}): Promise<Hash> {
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'cancelPayrollRun',
    args: [BigInt(params.runId)],
    account: params.account,
  })
  const gas_cancelPayrollRun = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'cancelPayrollRun',
      args: [BigInt(params.runId)],
      account: params.account,
    }),
    GAS_FLOORS.cancelPayrollRun,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'cancelPayrollRun',
    args: [BigInt(params.runId)],
    account: params.account,
    chain: bscTestnet,
    gas: gas_cancelPayrollRun,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Cancel payroll run transaction reverted')
  return hash
}

export type FundingProgress =
  | 'Checking balance'
  | 'Approving this run (1 hour)'
  | 'Funding'
  | 'Verifying funding'
  | 'Revoking token approval'
  | 'Opening claims'

export type FundingResult = {
  /** Hash of the last transaction that changed the run (opening claims, or funding if claims stayed closed). */
  hash: Hash
  /** True only when the run holds the full total and recipients can now claim. */
  funded: boolean
}

function toBigIntValue(entry: { value: boolean | bigint | number | string }, label: string): bigint {
  if (typeof entry.value === 'bigint' || typeof entry.value === 'number') return BigInt(entry.value)
  throw new Error(`Unexpected ${label} value`)
}

type WriteParams = {
  walletClient: WalletClient
  publicClient: PublicClient
  account: Address
}

async function sendOpenClaims(params: WriteParams & { contractAddress: Address; runId: number }): Promise<Hash> {
  const args = [BigInt(params.runId)] as const
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'openClaims',
    args,
    account: params.account,
  })
  const gas = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'openClaims',
      args,
      account: params.account,
    }),
    GAS_FLOORS.openClaims,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'openClaims',
    args,
    account: params.account,
    chain: bscTestnet,
    gas,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Opening claims reverted')
  return hash
}

async function readFundedFlag(params: WriteParams & { contractAddress: Address; runId: number }): Promise<boolean> {
  const handle = await params.publicClient.readContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'getFundedFlag',
    args: [BigInt(params.runId)],
  }) as `0x${string}`
  const [entry] = await decryptHandles({
    walletClient: params.walletClient,
    publicClient: params.publicClient,
    account: params.account,
    requests: [{ contractAddress: params.contractAddress, handle }],
  })
  if (typeof entry.value !== 'boolean') throw new Error('Unexpected funding flag value')
  return entry.value
}

/**
 * Funds a run in up to four steps: approve the payroll contract on the token, pull the funds,
 * revoke the approval, then (only if the encrypted "fully funded" flag decrypts to true) open claims.
 * If funding did not go through the run stays Approved and nothing is lost, so the administrator can
 * top up and run this again. If an earlier attempt already pulled the funds but opening claims failed,
 * this resumes at the last step instead of charging again.
 */
export async function fundPayrollRunOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  account: Address
  onProgress?: (step: FundingProgress) => void
}): Promise<FundingResult> {
  await ensureFhevmRuntime()
  const step = { ...params }

  params.onProgress?.('Checking balance')
  const alreadySubmitted = await params.publicClient.readContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'isFundingSubmitted',
    args: [BigInt(params.runId)],
  }) as boolean
  if (alreadySubmitted && (await readFundedFlag(step))) {
    params.onProgress?.('Opening claims')
    return { hash: await sendOpenClaims(step), funded: true }
  }

  const tokenAddress = await params.publicClient.readContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'confidentialToken',
  }) as Address

  const [totalHandle, balanceHandle] = await Promise.all([
    params.publicClient.readContract({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'getEncryptedTotal',
      args: [BigInt(params.runId)],
    }) as Promise<`0x${string}`>,
    params.publicClient.readContract({
      address: tokenAddress,
      abi: confidentialTokenAbi,
      functionName: 'confidentialBalanceOf',
      args: [params.account],
    }) as Promise<`0x${string}`>,
  ])

  if (isZeroHandle(balanceHandle)) {
    throw new Error(NO_TOKEN_BALANCE_MESSAGE)
  }

  const [totalEntry, balanceEntry] = await decryptHandles({
    walletClient: params.walletClient,
    publicClient: params.publicClient,
    account: params.account,
    requests: [
      { contractAddress: params.contractAddress, handle: totalHandle },
      { contractAddress: tokenAddress, handle: balanceHandle },
    ],
  })
  const total = toBigIntValue(totalEntry, 'run total')
  const balance = toBigIntValue(balanceEntry, 'confidential token balance')
  if (balance < total) {
    throw new Error("Your confidential token balance is lower than this run's total. Top up before funding.")
  }

  params.onProgress?.('Approving this run (1 hour)')
  // Use the chain's clock, not the browser's: a skewed local clock would make the window too short or already expired.
  const latestBlock = await params.publicClient.getBlock()
  const until = Number(latestBlock.timestamp) + 60 * 60
  const gas_setOperator = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: tokenAddress,
      abi: confidentialTokenAbi,
      functionName: 'setOperator',
      args: [params.contractAddress, until],
      account: params.account,
    }),
    GAS_FLOORS.setOperator,
  )
  const operatorHash = await params.walletClient.writeContract({
    address: tokenAddress,
    abi: confidentialTokenAbi,
    functionName: 'setOperator',
    args: [params.contractAddress, until],
    account: params.account,
    chain: bscTestnet,
    gas: gas_setOperator,
  })
  const operatorReceipt = await params.publicClient.waitForTransactionReceipt({ hash: operatorHash })
  if (operatorReceipt.status !== 'success') throw new Error('Token operator authorization reverted')

  params.onProgress?.('Funding')
  const fundingReference = keccak256(toHex(`payflow-funding:${params.runId}:${Date.now()}`))
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'fundPayrollRun',
    args: [BigInt(params.runId), fundingReference],
    account: params.account,
  })
  const gas_fundPayrollRun = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'fundPayrollRun',
      args: [BigInt(params.runId), fundingReference],
      account: params.account,
    }),
    GAS_FLOORS.fundPayrollRun,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'fundPayrollRun',
    args: [BigInt(params.runId), fundingReference],
    account: params.account,
    chain: bscTestnet,
    gas: gas_fundPayrollRun,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Funding transaction reverted')

  // The payroll contract no longer needs spending rights. Best effort: the approval expires after an hour anyway,
  // so a rejected or failed revoke must not stop the run from being funded.
  params.onProgress?.('Revoking token approval')
  try {
    const revokeHash = await params.walletClient.writeContract({
      address: tokenAddress,
      abi: confidentialTokenAbi,
      functionName: 'setOperator',
      args: [params.contractAddress, 0],
      account: params.account,
      chain: bscTestnet,
      gas: GAS_FLOORS.setOperator,
    })
    await params.publicClient.waitForTransactionReceipt({ hash: revokeHash })
  } catch (error) {
    console.warn('[PayFlow] could not revoke the token approval; it expires after 1 hour', error)
  }

  params.onProgress?.('Verifying funding')
  const funded = await readFundedFlag(step)
  if (!funded) return { hash, funded: false }

  params.onProgress?.('Opening claims')
  return { hash: await sendOpenClaims(step), funded: true }
}

export async function claimPaymentOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  account: Address
}): Promise<Hash> {
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'claim',
    args: [BigInt(params.runId)],
    account: params.account,
  })
  const gas_claim = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'claim',
      args: [BigInt(params.runId)],
      account: params.account,
    }),
    GAS_FLOORS.claim,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'claim',
    args: [BigInt(params.runId)],
    account: params.account,
    chain: bscTestnet,
    gas: gas_claim,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Claim transaction reverted')
  return hash
}

export async function reclaimUnclaimedOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  account: Address
}): Promise<Hash> {
  await params.publicClient.simulateContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'reclaimUnclaimed',
    args: [BigInt(params.runId)],
    account: params.account,
  })
  const gas_reclaimUnclaimed = await bufferedGas(
    () => params.publicClient.estimateContractGas({
      address: params.contractAddress,
      abi: privatePayrollAbi,
      functionName: 'reclaimUnclaimed',
      args: [BigInt(params.runId)],
      account: params.account,
    }),
    GAS_FLOORS.reclaimUnclaimed,
  )
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'reclaimUnclaimed',
    args: [BigInt(params.runId)],
    account: params.account,
    chain: bscTestnet,
    gas: gas_reclaimUnclaimed,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Reclaim transaction reverted')
  return hash
}

let fhevmRuntimePromise: Promise<void> | undefined

function ensureFhevmRuntime(): Promise<void> {
  if (!fhevmRuntimePromise) {
    fhevmRuntimePromise = (async () => {
      setFhevmRuntimeConfig({ wasmAssetLoadMode: 'embedded-base64' })
      await initFhevmRuntime()
    })().catch((error) => {
      fhevmRuntimePromise = undefined
      throw error
    })
  }
  return fhevmRuntimePromise
}

type DecryptedEntry = { type: string; value: boolean | bigint | number | string }

async function decryptHandles(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  account: Address
  requests: Array<{ contractAddress: Address; handle: `0x${string}` }>
}): Promise<DecryptedEntry[]> {
  await ensureFhevmRuntime()
  const fhevm = createPayflowFhevmClient(params.publicClient)
  const transportKeyPair = await fhevm.generateTransportKeyPair()
  const contractAddresses = [...new Set(params.requests.map((request) => request.contractAddress))]
  const signedPermit = await signDecryptionPermit(fhevm, {
    contractAddresses,
    startTimestamp: Math.floor(Date.now() / 1000),
    durationSeconds: DECRYPTION_PERMIT_SECONDS,
    signerAddress: params.account,
    signer: params.walletClient,
    transportKeyPair,
  })
  const decrypted = await fhevm.decryptValuesFromPairs({
    pairs: params.requests.map((request) => ({
      encryptedValue: request.handle,
      contractAddress: request.contractAddress,
    })),
    transportKeyPair,
    signedPermit,
  })
  return decrypted as DecryptedEntry[]
}

export async function revealPaymentOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  recipient: Address
  account: Address
}): Promise<bigint> {
  await ensureFhevmRuntime()

  const handle = await params.publicClient.readContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'getEncryptedPayment',
    args: [BigInt(params.runId), params.recipient],
  }) as `0x${string}`

  const [decrypted] = await decryptHandles({
    walletClient: params.walletClient,
    publicClient: params.publicClient,
    account: params.account,
    requests: [{ contractAddress: params.contractAddress, handle }],
  })

  if (typeof decrypted.value !== 'bigint' && typeof decrypted.value !== 'number') {
    throw new Error('Unexpected decrypted payment value')
  }
  return BigInt(decrypted.value)
}

/**
 * Administrator only: decrypts the payment of each recipient in the browser, with one signed permit.
 * The result is kept in memory by the caller and is never uploaded.
 */
export async function revealRunAmountsOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  account: Address
  payments: Array<{ recipient: Address; handle: `0x${string}` }>
}): Promise<Map<string, bigint>> {
  const amounts = new Map<string, bigint>()
  if (params.payments.length === 0) return amounts
  const decrypted = await decryptHandles({
    walletClient: params.walletClient,
    publicClient: params.publicClient,
    account: params.account,
    requests: params.payments.map((payment) => ({ contractAddress: params.contractAddress, handle: payment.handle })),
  })
  decrypted.forEach((entry, index) => {
    if (typeof entry.value !== 'bigint' && typeof entry.value !== 'number') throw new Error('Unexpected decrypted payment value')
    amounts.set(params.payments[index].recipient.toLowerCase(), BigInt(entry.value))
  })
  return amounts
}
