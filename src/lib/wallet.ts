import { createPublicClient, createWalletClient, custom, fallback, http, type Address, type PublicClient, type WalletClient } from 'viem'
import { bscTestnet } from 'viem/chains'
import { isPayflowChain, payflowChainId, payflowChainParams, payflowRpcUrls } from './chain'

type InjectedEthereum = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
  on?: (event: string, listener: (...args: unknown[]) => void) => void
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
  isMetaMask?: boolean
  isOkxWallet?: boolean
  isSubWallet?: boolean
  isPhantom?: boolean
  isRabby?: boolean
  isBraveWallet?: boolean
}

export type Eip6963ProviderInfo = {
  uuid: string
  name: string
  icon: string
  rdns: string
}

export type DiscoveredWallet = {
  id: WalletId
  provider: InjectedEthereum
  info?: Eip6963ProviderInfo
}

type Eip6963ProviderDetail = {
  info: Eip6963ProviderInfo
  provider: InjectedEthereum
}

declare global {
  interface Window {
    ethereum?: InjectedEthereum
    okxwallet?: InjectedEthereum
    SubWallet?: InjectedEthereum
    phantom?: { ethereum?: InjectedEthereum }
  }
  interface WindowEventMap {
    'eip6963:announceProvider': CustomEvent<Eip6963ProviderDetail>
  }
}

export type KnownWalletId = 'okx' | 'metamask' | 'rabby' | 'subwallet' | 'phantom' | 'walletconnect'

/** A curated wallet, or any other wallet that announced itself through EIP-6963 (`eip6963:<rdns>`). */
export type WalletId = KnownWalletId | `eip6963:${string}`

export const walletLabels: Record<KnownWalletId, string> = {
  okx: 'OKX Wallet',
  metamask: 'MetaMask',
  rabby: 'Rabby Wallet',
  subwallet: 'SubWallet',
  phantom: 'Phantom',
  walletconnect: 'WalletConnect',
}

/** Where to get each curated browser wallet. */
export const walletInstallUrls: Partial<Record<KnownWalletId, string>> = {
  okx: 'https://www.okx.com/web3',
  metamask: 'https://metamask.io/download',
  rabby: 'https://rabby.io',
  subwallet: 'https://subwallet.app',
  phantom: 'https://phantom.com/download',
}

/** Display order of the curated wallets. */
export const knownWalletOrder: KnownWalletId[] = ['okx', 'metamask', 'rabby', 'subwallet', 'phantom']

export type WalletConnection = {
  mode: 'wallet' | 'demo'
  walletId?: WalletId
  address?: Address
  chainId?: number
  walletClient?: WalletClient
  publicClient: PublicClient
  onCorrectChain: boolean
}

let activeProvider: InjectedEthereum | undefined
let activeWalletId: WalletId | undefined

export function createPayflowPublicClient(): PublicClient {
  return createPublicClient({
    chain: bscTestnet,
    // Each endpoint is tried once per round, then the whole list once more. Retrying inside every endpoint as well
    // multiplied one failed read into hundreds of requests when the network was down.
    transport: fallback(
      payflowRpcUrls.map((url) => http(url, { retryCount: 0, timeout: 10_000 })),
      { retryCount: 1 },
    ),
  })
}

/** Maps an EIP-6963 announcement to one of our wallet ids. Unknown wallets keep their own reverse-DNS id. */
export function walletIdFromInfo(info: Pick<Eip6963ProviderInfo, 'rdns' | 'name'>): WalletId {
  const rdns = info.rdns.toLowerCase()
  const name = info.name.toLowerCase()
  if (rdns.includes('rabby') || name.includes('rabby')) return 'rabby'
  if (rdns.includes('okx') || rdns.includes('okex') || name.includes('okx')) return 'okx'
  if (rdns === 'io.metamask' || rdns.includes('metamask') || name.includes('metamask')) return 'metamask'
  if (rdns.includes('subwallet') || name.includes('subwallet')) return 'subwallet'
  if (rdns.includes('phantom') || name.includes('phantom')) return 'phantom'
  return `eip6963:${rdns || name}`
}

export async function discoverWalletProviders(timeoutMs = 250): Promise<Map<WalletId, DiscoveredWallet>> {
  const providers = new Map<WalletId, DiscoveredWallet>()
  if (typeof window === 'undefined') return providers

  const onAnnounce = (event: Event) => {
    const detail = (event as CustomEvent<Eip6963ProviderDetail>).detail
    if (!detail?.provider || !detail.info) return
    const id = walletIdFromInfo(detail.info)
    if (!providers.has(id)) providers.set(id, { id, provider: detail.provider, info: detail.info })
  }

  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.dispatchEvent(new Event('eip6963:requestProvider'))

  await new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs))
  window.removeEventListener('eip6963:announceProvider', onAnnounce)

  // Wallet-specific globals that exist even in older versions without EIP-6963.
  if (!providers.has('okx')) {
    const okx = window.okxwallet ?? (window.ethereum?.isOkxWallet ? window.ethereum : undefined)
    if (okx) providers.set('okx', { id: 'okx', provider: okx })
  }
  if (!providers.has('subwallet')) {
    const subwallet = window.SubWallet ?? (window.ethereum?.isSubWallet ? window.ethereum : undefined)
    if (subwallet) providers.set('subwallet', { id: 'subwallet', provider: subwallet })
  }
  if (!providers.has('phantom')) {
    const phantom = window.phantom?.ethereum ?? (window.ethereum?.isPhantom ? window.ethereum : undefined)
    if (phantom) providers.set('phantom', { id: 'phantom', provider: phantom })
  }

  // The shared `window.ethereum` flags are unreliable: Rabby and Brave also set `isMetaMask`. Use them only when no
  // wallet announced itself, and check for Rabby before MetaMask.
  const injected = window.ethereum
  if (providers.size === 0 && injected) {
    if (injected.isRabby) providers.set('rabby', { id: 'rabby', provider: injected })
    else if (injected.isMetaMask && !injected.isBraveWallet) providers.set('metamask', { id: 'metamask', provider: injected })
  }

  return providers
}

async function resolveWalletProvider(walletId: WalletId): Promise<InjectedEthereum> {
  if (walletId === 'walletconnect') {
    throw new Error('WalletConnect is not configured in this build. Choose a browser wallet extension.')
  }
  const providers = await discoverWalletProviders()
  const discovered = providers.get(walletId)
  if (!discovered) {
    const label = walletId in walletLabels ? walletLabels[walletId as KnownWalletId] : 'That wallet'
    const url = walletInstallUrls[walletId as KnownWalletId]
    throw new Error(`${label} was not detected in this browser. ${url ? `Install it from ${url} and refresh this page.` : 'Install the extension and refresh this page.'}`)
  }
  return discovered.provider
}

async function connectWithProvider(provider: InjectedEthereum, walletId: WalletId | undefined, publicClient: PublicClient): Promise<WalletConnection> {
  activeProvider = provider
  activeWalletId = walletId

  const accounts = await provider.request({ method: 'eth_requestAccounts' }) as string[]
  const address = accounts[0] as Address | undefined
  if (!address) throw new Error('No wallet account was authorized')

  const walletClient = createWalletClient({
    account: address,
    chain: bscTestnet,
    transport: custom(provider),
  })
  const chainId = await walletClient.getChainId()

  return {
    mode: 'wallet',
    walletId,
    address,
    chainId,
    walletClient,
    publicClient,
    onCorrectChain: isPayflowChain(chainId),
  }
}

export async function connectBrowserWallet(walletId?: WalletId): Promise<WalletConnection> {
  const publicClient = createPayflowPublicClient()
  if (!walletId) {
    if (!window.ethereum) return { mode: 'demo', publicClient, onCorrectChain: false }
    return connectWithProvider(window.ethereum, undefined, publicClient)
  }
  const provider = await resolveWalletProvider(walletId)
  return connectWithProvider(provider, walletId, publicClient)
}

export async function reconnectBrowserWallet(): Promise<WalletConnection | null> {
  if (!activeProvider) return null
  return connectWithProvider(activeProvider, activeWalletId, createPayflowPublicClient())
}

export async function disconnectBrowserWallet(): Promise<void> {
  const provider = activeProvider ?? window.ethereum
  try {
    await provider?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] })
  } catch {}
  activeProvider = undefined
  activeWalletId = undefined
}

function currentProvider(): InjectedEthereum | undefined {
  return activeProvider ?? window.ethereum
}

export async function switchToPayflowChain(): Promise<void> {
  const provider = currentProvider()
  if (!provider) throw new Error('No wallet provider is connected')

  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: payflowChainParams.chainId }],
    })
  } catch (error) {
    const code = (error as { code?: number } | null)?.code
    if (code !== 4902) throw error
    await provider.request({
      method: 'wallet_addEthereumChain',
      params: [payflowChainParams],
    })
  }
}

export async function getWalletChainId(): Promise<number | undefined> {
  const provider = currentProvider()
  if (!provider) return undefined
  const chainIdHex = await provider.request({ method: 'eth_chainId' }) as string
  return Number.parseInt(chainIdHex, 16)
}

export function onWalletChainChanged(handler: (chainId: number) => void): () => void {
  const provider = currentProvider()
  if (!provider?.on || !provider.removeListener) return () => undefined

  const listener = (...args: unknown[]) => {
    const value = args[0]
    if (typeof value === 'string') handler(Number.parseInt(value, 16))
    else if (typeof value === 'number') handler(value)
  }

  provider.on('chainChanged', listener)
  return () => provider.removeListener?.('chainChanged', listener)
}

export function onWalletAccountsChanged(handler: (accounts: string[]) => void): () => void {
  const provider = currentProvider()
  if (!provider?.on || !provider.removeListener) return () => undefined

  const listener = (...args: unknown[]) => {
    const accounts = args[0]
    if (Array.isArray(accounts)) handler(accounts as string[])
  }

  provider.on('accountsChanged', listener)
  return () => provider.removeListener?.('accountsChanged', listener)
}

export function isExpectedChain(chainId: number | undefined): boolean {
  return chainId === payflowChainId
}
