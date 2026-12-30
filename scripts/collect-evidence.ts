/// <reference types="node" />
/**
 * Read-only evidence collector. Usage: npm run evidence -- <runId>
 * Writes docs/evidence.md with public data only (addresses, events, encrypted handles, ACL checks).
 * Needs no wallet and no secrets. Optional env: VITE_PAYFLOW_PAYROLL_ADDRESS, VITE_PAYFLOW_DEPLOY_BLOCK,
 * VITE_BNB_TESTNET_RPC_URL.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { createPublicClient, fallback, http, type Address, type PublicClient } from 'viem'
import { bscTestnet } from 'viem/chains'
import { formatEvidence, type EvidenceAccessCheck } from '../src/lib/evidence'
import {
  classifyAddress,
  mapAccessResults,
  randomAddress,
  readAccess,
  readRunEvents,
  readRunSnapshot,
} from '../src/lib/verify'

const DEFAULT_CONTRACT = '0xa74f431270ca7472192b92d0581bb36a95af717c'
const DEFAULT_TOKEN = '0xbD875FBC6048461f703691793049Da082CeF9e78'
const DEFAULT_DEPLOY_BLOCK = '151290272'
const EXPLORER = 'https://testnet.bscscan.com'

// Load .env.local / .env when present, so the same RPC URL as the app is used (Node 20.12+).
for (const file of ['.env.local', '.env']) {
  try {
    process.loadEnvFile(file)
  } catch {
    /* the file does not exist */
  }
}

const runArg = process.argv.slice(2).find((arg) => /^\d+$/.test(arg))
if (runArg === undefined) {
  console.error('Usage: npm run evidence -- <runId>')
  process.exit(1)
}
const runId = Number(runArg)

const contractAddress = (process.env.VITE_PAYFLOW_PAYROLL_ADDRESS || DEFAULT_CONTRACT) as Address
const tokenAddress = process.env.VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS || DEFAULT_TOKEN
const floorBlock = BigInt(process.env.VITE_PAYFLOW_DEPLOY_BLOCK || DEFAULT_DEPLOY_BLOCK)
const rpcUrls = [...new Set([
  process.env.VITE_BNB_TESTNET_RPC_URL,
  process.env.VITE_BNB_TESTNET_RPC_URL_2,
  process.env.VITE_BNB_TESTNET_RPC_URL_3,
  'https://data-seed-prebsc-1-s1.binance.org:8545',
  'https://bsc-testnet-rpc.publicnode.com',
  'https://data-seed-prebsc-2-s1.binance.org:8545',
].map((url) => url?.trim()).filter((url): url is string => Boolean(url)))]

// One client per RPC, so a node that has pruned old history is skipped for that request.
const clients = rpcUrls.map((url) => createPublicClient({ chain: bscTestnet, transport: http(url, { retryCount: 1 }) }) as PublicClient)
const client = createPublicClient({
  chain: bscTestnet,
  transport: fallback(rpcUrls.map((url) => http(url, { retryCount: 1 }))),
}) as PublicClient

const snapshot = await readRunSnapshot(client, contractAddress, runId)
const scan = await readRunEvents(clients, contractAddress, runId, snapshot.createdAt, undefined, floorBlock)

const targets: Array<{ label: string; address: Address }> = [
  { label: 'Administrator', address: snapshot.administrator },
  ...snapshot.recipients.map((recipient, index) => ({ label: `Recipient ${index + 1}`, address: recipient.address })),
  { label: 'Payroll contract', address: contractAddress },
  { label: 'Random address', address: randomAddress() },
]

const checks: EvidenceAccessCheck[] = []
for (const target of targets) {
  const answers = await readAccess(client, target.address, snapshot.handles)
  const role = classifyAddress(target.address, snapshot, contractAddress)
  checks.push({ ...target, role, rows: mapAccessResults(snapshot.handles, answers, role, target.address) })
}

const text = formatEvidence({
  generatedAt: new Date().toISOString(),
  explorerBase: EXPLORER,
  contractAddress,
  tokenAddress,
  runId,
  status: snapshot.status,
  recipientCount: snapshot.recipientCount,
  claimedCount: snapshot.claimedCount,
  fundingSubmitted: snapshot.fundingSubmitted,
  claimDeadline: snapshot.claimDeadline,
  events: scan.events,
  failedRanges: scan.failedRanges,
  recipients: snapshot.recipients,
  checks,
})

mkdirSync('docs', { recursive: true })
writeFileSync('docs/evidence.md', text)
console.log(`Wrote docs/evidence.md for run ${runId} (${scan.events.length} events, ${snapshot.recipients.length} recipients).`)
if (scan.failedRanges > 0) console.log(`Warning: ${scan.failedRanges} block range(s) could not be read. Your RPC no longer serves that history. Set VITE_BNB_TESTNET_RPC_URL in .env.local to an archive-capable endpoint (for example an Alchemy BNB testnet URL) and run again.`)
else if (!scan.complete) console.log('Note: the event scan did not reach the latest block; older runs may need a larger scan range.')
