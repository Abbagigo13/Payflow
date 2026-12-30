import { createPublicClient, fallback, http, type PublicClient } from 'viem'
import { sepolia as viemSepolia } from 'viem/chains'
import { createFhevmClient } from '@fhevm/sdk/viem'
import { bscTestnet as fhevmBscTestnet, sepolia as fhevmSepolia } from '@fhevm/sdk/chains'

/**
 * Why Ethereum Sepolia?
 * BNB testnet has no KMSGeneration contract of its own. Zama's testnet key service (relayer + gateway)
 * is shared with Sepolia, so the SDK verifies the FHE public key and CRS against the KMSGeneration
 * contract on Ethereum Sepolia. Without this, encryption fails with
 * "Chain 97 has no KMSGeneration contract to verify the FHE public key and CRS against".
 */
const DEFAULT_SEPOLIA_RPC_URLS = [
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://sepolia.drpc.org',
  'https://1rpc.io/sepolia',
]

/** Optional VITE_SEPOLIA_RPC_URL goes first; defaults follow; blanks and duplicates are dropped. */
export function getKeyVerificationRpcUrls(custom?: string): string[] {
  const urls = [custom?.trim(), ...DEFAULT_SEPOLIA_RPC_URLS].filter(
    (url): url is string => typeof url === 'string' && url.length > 0,
  )
  return [...new Set(urls)]
}

/**
 * How long a signed decryption permit is valid. The SDK only accepts whole days
 * (a multiple of 86,400 seconds), so the shortest possible permit is 1 day.
 */
export const DECRYPTION_PERMIT_SECONDS = 86_400

let sepoliaClient: PublicClient | undefined

function ethereumSepoliaClient(): PublicClient {
  if (!sepoliaClient) {
    const urls = getKeyVerificationRpcUrls(import.meta.env?.VITE_SEPOLIA_RPC_URL as string | undefined)
    sepoliaClient = createPublicClient({
      chain: viemSepolia,
      transport: fallback(urls.map((url) => http(url, { retryCount: 1, timeout: 10_000 }))),
    }) as PublicClient
  }
  return sepoliaClient
}

/** The only place the app creates an FHEVM client, so key verification is always configured. */
export function createPayflowFhevmClient(publicClient: PublicClient) {
  return createFhevmClient({
    publicClient,
    chain: fhevmBscTestnet,
    options: {
      keyVerification: { chain: fhevmSepolia, client: ethereumSepoliaClient() },
    },
  })
}