import { createPublicClient, createWalletClient, custom, http, type Address, type PublicClient, type WalletClient } from 'viem'
import { bscTestnet } from 'viem/chains'
import { isPayflowChain, payflowChainId, payflowChainParams, payflowConfig } from './chain'

type InjectedEthereum = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>
  on?: (event: string, listener: (...args: unknown[]) => void) => void
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void
}

declare global {
  interface Window {
    ethereum?: InjectedEthereum
  }
}

export type WalletConnection = {
  mode: 'wallet' | 'demo'
  address?: Address
  chainId?: number
  walletClient?: WalletClient
  publicClient: PublicClient
  onCorrectChain: boolean
}

export function createPayflowPublicClient(): PublicClient {
  return createPublicClient({
    chain: bscTestnet,
    transport: http(payflowConfig.rpcUrl),
  })
}

export async function connectBrowserWallet(): Promise<WalletConnection> {
  const publicClient = createPayflowPublicClient()
  if (!window.ethereum) return { mode: 'demo', publicClient, onCorrectChain: false }

  const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' }) as string[]
  const address = accounts[0] as Address | undefined
  if (!address) return { mode: 'demo', publicClient, onCorrectChain: false }

  const walletClient = createWalletClient({
    account: address,
    chain: bscTestnet,
    transport: custom(window.ethereum),
  })
  const chainId = await walletClient.getChainId()

  return {
    mode: 'wallet',
    address,
    chainId,
    walletClient,
    publicClient,
    onCorrectChain: isPayflowChain(chainId),
  }
}

export async function switchToPayflowChain(): Promise<void> {
  if (!window.ethereum) throw new Error('No injected wallet was found')

  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: payflowChainParams.chainId }],
    })
  } catch (error) {
    const code = (error as { code?: number } | null)?.code
    if (code !== 4902) throw error
    await window.ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [payflowChainParams],
    })
  }
}

export async function getWalletChainId(): Promise<number | undefined> {
  if (!window.ethereum) return undefined
  const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' }) as string
  return Number.parseInt(chainIdHex, 16)
}

export function onWalletChainChanged(handler: (chainId: number) => void): () => void {
  const ethereum = window.ethereum
  if (!ethereum?.on || !ethereum.removeListener) return () => undefined

  const listener = (...args: unknown[]) => {
    const value = args[0]
    if (typeof value === 'string') handler(Number.parseInt(value, 16))
    else if (typeof value === 'number') handler(value)
  }

  ethereum.on('chainChanged', listener)
  return () => ethereum.removeListener?.('chainChanged', listener)
}

export function onWalletAccountsChanged(handler: (accounts: string[]) => void): () => void {
  const ethereum = window.ethereum
  if (!ethereum?.on || !ethereum.removeListener) return () => undefined

  const listener = (...args: unknown[]) => {
    const accounts = args[0]
    if (Array.isArray(accounts)) handler(accounts as string[])
  }

  ethereum.on('accountsChanged', listener)
  return () => ethereum.removeListener?.('accountsChanged', listener)
}

export function isExpectedChain(chainId: number | undefined): boolean {
  return chainId === payflowChainId
}
