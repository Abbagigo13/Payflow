import {
  keccak256,
  maxUint256,
  toHex,
  type Address,
  type Hash,
  type PublicClient,
  type WalletClient,
} from 'viem'
import { bscTestnet } from 'viem/chains'
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from '@fhevm/sdk/viem'
import { bscTestnet as fhevmBscTestnet } from '@fhevm/sdk/chains'
import { signDecryptionPermit } from '@fhevm/sdk/actions/chain'
import { shortAddress } from './chain'

export const confidentialTokenAbi = [
  {
    type: 'function',
    name: 'isOperator',
    stateMutability: 'view',
    inputs: [{ name: 'holder', type: 'address' }, { name: 'spender', type: 'address' }],
    outputs: [{ name: 'success', type: 'bool' }, { name: 'limit', type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'setOperator',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'operator', type: 'address' },
      { name: 'until', type: 'uint48' },
      { name: 'limit', type: 'bytes32' },
      { name: 'inputProof', type: 'bytes' },
    ],
    outputs: [],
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
  { type: 'function', name: 'claim', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'cancelPayrollRun', stateMutability: 'nonpayable', inputs: [{ name: 'runId', type: 'uint256' }], outputs: [] },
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
  { type: 'function', name: 'getEncryptedPayment', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }, { name: 'recipient', type: 'address' }], outputs: [{ name: '', type: 'bytes32' }] },
  { type: 'function', name: 'hasClaimed', stateMutability: 'view', inputs: [{ name: 'runId', type: 'uint256' }, { name: 'recipient', type: 'address' }], outputs: [{ name: '', type: 'bool' }] },
  { type: 'event', name: 'PayrollRunCreated', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: false, name: 'createdAt', type: 'uint64' }] },
  { type: 'event', name: 'PaymentAdded', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: true, name: 'recipient', type: 'address' }] },
  { type: 'event', name: 'PayrollRunApproved', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }] },
  { type: 'event', name: 'PayrollRunFunded', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: true, name: 'fundingReference', type: 'bytes32' }] },
  { type: 'event', name: 'PaymentClaimed', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }, { indexed: true, name: 'recipient', type: 'address' }] },
  { type: 'event', name: 'PayrollRunCompleted', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }] },
  { type: 'event', name: 'PayrollRunCancelled', anonymous: false, inputs: [{ indexed: true, name: 'runId', type: 'uint256' }] },
] as const

export type OnChainRunStatus = 'Draft' | 'Approved' | 'Funded' | 'Completed' | 'Cancelled'

const statusNames: OnChainRunStatus[] = ['Draft', 'Approved', 'Funded', 'Completed', 'Cancelled']

export type OnChainPayrollRun = {
  runId: number
  status: OnChainRunStatus
  createdAt: number
  recipientCount: number
  claimedCount: number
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
  return Boolean(import.meta.env.VITE_PAYFLOW_PAYROLL_ADDRESS)
}

export function payrollContractAddress(): Address | undefined {
  const value = import.meta.env.VITE_PAYFLOW_PAYROLL_ADDRESS
  return value ? value as Address : undefined
}

type RawRun = {
  status: number
  createdAt: bigint
  recipientCount: number
  claimedCount: number
}

function toRun(runId: number, raw: RawRun, recipients: Address[]): OnChainPayrollRun {
  return {
    runId,
    status: statusNames[raw.status] ?? 'Draft',
    createdAt: Number(raw.createdAt),
    recipientCount: Number(raw.recipientCount),
    claimedCount: Number(raw.claimedCount),
    recipients,
  }
}

export async function readOnChainRun(publicClient: PublicClient, contractAddress: Address, runId: number): Promise<OnChainPayrollRun> {
  const [raw, recipients] = await Promise.all([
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
  ])
  return toRun(runId, raw, recipients)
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
    }
  }))
  return payments
}

function deployBlock(): bigint {
  const raw = import.meta.env.VITE_PAYFLOW_DEPLOY_BLOCK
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

export async function readOnChainActivity(publicClient: PublicClient, contractAddress: Address): Promise<OnChainActivity[]> {
  const logs = await publicClient.getContractEvents({
    address: contractAddress,
    abi: privatePayrollAbi,
    fromBlock: deployBlock(),
    toBlock: 'latest',
  })
  const recent = [...logs]
    .sort((a, b) => Number(b.blockNumber - a.blockNumber) || b.logIndex - a.logIndex)
    .slice(0, 25)

  const blockNumbers = [...new Set(recent.map((log) => log.blockNumber))]
  const timestamps = new Map<bigint, number>()
  await Promise.all(blockNumbers.map(async (blockNumber) => {
    try {
      const block = await publicClient.getBlock({ blockNumber })
      timestamps.set(blockNumber, Number(block.timestamp))
    } catch {}
  }))

  return recent.map((log) => {
    const raw = log as unknown as {
      eventName: string
      args: Record<string, unknown>
      blockNumber: bigint
      logIndex: number
      transactionHash: Hash
    }
    const runId = Number(raw.args.runId ?? 0)
    const recipient = raw.args.recipient as Address | undefined
    let title = 'Payroll activity'
    let detail = `Run #${runId}`
    let icon: OnChainActivity['icon'] = 'approved'

    if (raw.eventName === 'PayrollRunCreated') {
      title = 'Payroll run created'
    } else if (raw.eventName === 'PaymentAdded') {
      title = 'Payment added'
      detail = `Run #${runId} · ${recipient ? shortAddress(recipient) : 'recipient'}`
    } else if (raw.eventName === 'PayrollRunApproved') {
      title = 'Payroll run approved'
    } else if (raw.eventName === 'PayrollRunFunded') {
      title = 'Payroll run funded'
      icon = 'funded'
    } else if (raw.eventName === 'PaymentClaimed') {
      title = 'Payment claimed'
      detail = `Run #${runId} · ${recipient ? shortAddress(recipient) : 'recipient'}`
      icon = 'claimed'
    } else if (raw.eventName === 'PayrollRunCompleted') {
      title = 'Payroll run completed'
      icon = 'claimed'
    } else if (raw.eventName === 'PayrollRunCancelled') {
      title = 'Payroll run cancelled'
    }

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
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'createPayrollRun',
    args: [],
    account: params.account,
    chain: bscTestnet,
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
  const fhevm = createFhevmClient({
    publicClient: params.publicClient,
    chain: fhevmBscTestnet,
  })
  const encrypted = await fhevm.encryptValue({
    value: { type: 'uint64', value: params.amount },
    contractAddress: params.contractAddress,
    userAddress: params.account,
  })
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'addPayment',
    args: [BigInt(params.runId), params.recipient, encrypted.encryptedValue as `0x${string}`, encrypted.inputProof],
    account: params.account,
    chain: bscTestnet,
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
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'approvePayrollRun',
    args: [BigInt(params.runId)],
    account: params.account,
    chain: bscTestnet,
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
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'cancelPayrollRun',
    args: [BigInt(params.runId)],
    account: params.account,
    chain: bscTestnet,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Cancel payroll run transaction reverted')
  return hash
}

export async function fundPayrollRunOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  account: Address
}): Promise<Hash> {
  const tokenAddress = await params.publicClient.readContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'confidentialToken',
  }) as Address

  const [isOperator] = await params.publicClient.readContract({
    address: tokenAddress,
    abi: confidentialTokenAbi,
    functionName: 'isOperator',
    args: [params.account, params.contractAddress],
  }) as [boolean, `0x${string}`]

  if (!isOperator) {
    const until = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60
    const operatorHash = await params.walletClient.writeContract({
      address: tokenAddress,
      abi: confidentialTokenAbi,
      functionName: 'setOperator',
      args: [params.contractAddress, until, toHex(maxUint256, { size: 32 }), '0x'],
      account: params.account,
      chain: bscTestnet,
    })
    const operatorReceipt = await params.publicClient.waitForTransactionReceipt({ hash: operatorHash })
    if (operatorReceipt.status !== 'success') throw new Error('Token operator authorization reverted')
  }

  const fundingReference = keccak256(toHex(`payflow-funding:${params.runId}:${Date.now()}`))
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'fundPayrollRun',
    args: [BigInt(params.runId), fundingReference],
    account: params.account,
    chain: bscTestnet,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Funding transaction reverted')
  return hash
}

export async function claimPaymentOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  account: Address
}): Promise<Hash> {
  const hash = await params.walletClient.writeContract({
    address: params.contractAddress,
    abi: privatePayrollAbi,
    functionName: 'claim',
    args: [BigInt(params.runId)],
    account: params.account,
    chain: bscTestnet,
  })
  const receipt = await params.publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error('Claim transaction reverted')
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

  const fhevm = createFhevmClient({
    publicClient: params.publicClient,
    chain: fhevmBscTestnet,
  })

  const transportKeyPair = await fhevm.generateTransportKeyPair()
  const signedPermit = await signDecryptionPermit(fhevm, {
    contractAddresses: [params.contractAddress],
    startTimestamp: Math.floor(Date.now() / 1000),
    durationSeconds: 600,
    signerAddress: params.account,
    signer: params.walletClient,
    transportKeyPair,
  })

  const decrypted = await fhevm.decryptValue({
    encryptedValue: handle,
    contractAddress: params.contractAddress,
    transportKeyPair,
    signedPermit,
  })

  if (typeof decrypted.value !== 'bigint' && typeof decrypted.value !== 'number') {
    throw new Error('Unexpected decrypted payment value')
  }
  return BigInt(decrypted.value)
}
