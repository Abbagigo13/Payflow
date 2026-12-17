import type { Address } from 'viem'
import { bscTestnet } from 'viem/chains'

export const payflowChain = bscTestnet
export const payflowChainId = bscTestnet.id

const rpcUrl = import.meta.env.VITE_BNB_TESTNET_RPC_URL || 'https://data-seed-prebsc-1-s1.binance.org:8545'

export const payflowConfig = {
  chainId: bscTestnet.id,
  chainName: 'BNB Smart Chain testnet',
  rpcUrl,
  explorerUrl: 'https://testnet.bscscan.com',
  payrollAddress: (import.meta.env.VITE_PAYFLOW_PAYROLL_ADDRESS || '') as Address | '',
  confidentialTokenAddress: (import.meta.env.VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS || '0xbD875FBC6048461f703691793049Da082CeF9e78') as Address,
  publicTokenAddress: (import.meta.env.VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS || '0xf468c93b4f9c5fc72698d0674b7c5c61ced124dc') as Address,
} as const

export const payflowChainParams = {
  chainId: `0x${bscTestnetIdHex()}`,
  chainName: 'BNB Smart Chain testnet',
  nativeCurrency: { name: 'tBNB', symbol: 'tBNB', decimals: 18 },
  rpcUrls: [rpcUrl],
  blockExplorerUrls: [payflowConfig.explorerUrl],
} as const

function bscTestnetIdHex() {
  return bscTestnet.id.toString(16)
}

export function isPayflowChain(chainId: number | undefined | null): boolean {
  return chainId === payflowChainId
}

export function explorerTransactionUrl(hash: string) {
  return `${payflowConfig.explorerUrl}/tx/${hash}`
}

export function explorerAddressUrl(address: string) {
  return `${payflowConfig.explorerUrl}/address/${address}`
}

export function shortAddress(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}
