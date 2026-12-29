import type { Address, Hash, PublicClient, WalletClient } from 'viem'
import { bscTestnet } from 'viem/chains'
import { bufferedGas, GAS_FLOORS } from './gas'

/** 1,000 tokens. The mock USDC and its confidential wrapper both use 6 decimals. */
export const TEST_TOKEN_AMOUNT = 1_000_000_000n

/** An account that never held the token has an all-zero balance handle (there is nothing to decrypt). */
export function isZeroHandle(handle: string): boolean {
  return /^0x0{64}$/i.test(handle)
}

export const NO_TOKEN_BALANCE_MESSAGE =
  'Your wallet holds no cUSDCMock yet. Click "Get test tokens" on the dashboard first, then fund the run.'

export type TestTokenStep = 'mint' | 'approve' | 'wrap'

/** Which of the three steps are still needed (steps already done are skipped). */
export function planTestTokenSteps(params: { balance: bigint; allowance: bigint; amount: bigint }): TestTokenStep[] {
  const steps: TestTokenStep[] = []
  if (params.balance < params.amount) steps.push('mint')
  if (params.allowance < params.amount) steps.push('approve')
  steps.push('wrap')
  return steps
}

const payrollTokenAbi = [
  { type: 'function', name: 'confidentialToken', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address' }] },
] as const

const mockErc20Abi = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'owner', type: 'address' }, { name: 'spender', type: 'address' }], outputs: [{ name: '', type: 'uint256' }] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 'spender', type: 'address' }, { name: 'value', type: 'uint256' }], outputs: [{ name: '', type: 'bool' }] },
  { type: 'function', name: 'mint', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] },
] as const

const confidentialWrapperAbi = [
  { type: 'function', name: 'underlying', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address' }] },
  { type: 'function', name: 'wrap', stateMutability: 'nonpayable', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [{ name: '', type: 'bytes32' }] },
] as const

/**
 * Testnet helper: mint mock USDC, approve the confidential wrapper, wrap it into the confidential token.
 * Every transaction carries an explicit gas limit, because some wallets cannot estimate these calls.
 * Returns the hash of the final wrap transaction.
 */
export async function getTestTokensOnChain(params: {
  walletClient: WalletClient
  publicClient: PublicClient
  contractAddress: Address
  account: Address
  onProgress?: (step: string) => void
}): Promise<Hash> {
  const { publicClient, walletClient, account } = params
  const wrapper = await publicClient.readContract({
    address: params.contractAddress,
    abi: payrollTokenAbi,
    functionName: 'confidentialToken',
  }) as Address
  const underlying = await publicClient.readContract({
    address: wrapper,
    abi: confidentialWrapperAbi,
    functionName: 'underlying',
  }) as Address

  const [balance, allowance] = await Promise.all([
    publicClient.readContract({ address: underlying, abi: mockErc20Abi, functionName: 'balanceOf', args: [account] }) as Promise<bigint>,
    publicClient.readContract({ address: underlying, abi: mockErc20Abi, functionName: 'allowance', args: [account, wrapper] }) as Promise<bigint>,
  ])
  const steps = planTestTokenSteps({ balance, allowance, amount: TEST_TOKEN_AMOUNT })
  const label = (step: TestTokenStep) => `${step === 'mint' ? 'Minting test USDC' : step === 'approve' ? 'Approving the wrapper' : 'Wrapping into confidential tokens'} (${steps.indexOf(step) + 1} of ${steps.length})`

  let lastHash: Hash | undefined
  for (const step of steps) {
    params.onProgress?.(label(step))
    if (step === 'mint') {
      await publicClient.simulateContract({ address: underlying, abi: mockErc20Abi, functionName: 'mint', args: [account, TEST_TOKEN_AMOUNT], account })
      const gas = await bufferedGas(() => publicClient.estimateContractGas({ address: underlying, abi: mockErc20Abi, functionName: 'mint', args: [account, TEST_TOKEN_AMOUNT], account }), GAS_FLOORS.mint)
      lastHash = await walletClient.writeContract({ address: underlying, abi: mockErc20Abi, functionName: 'mint', args: [account, TEST_TOKEN_AMOUNT], account, chain: bscTestnet, gas })
    } else if (step === 'approve') {
      await publicClient.simulateContract({ address: underlying, abi: mockErc20Abi, functionName: 'approve', args: [wrapper, TEST_TOKEN_AMOUNT], account })
      const gas = await bufferedGas(() => publicClient.estimateContractGas({ address: underlying, abi: mockErc20Abi, functionName: 'approve', args: [wrapper, TEST_TOKEN_AMOUNT], account }), GAS_FLOORS.approve)
      lastHash = await walletClient.writeContract({ address: underlying, abi: mockErc20Abi, functionName: 'approve', args: [wrapper, TEST_TOKEN_AMOUNT], account, chain: bscTestnet, gas })
    } else {
      await publicClient.simulateContract({ address: wrapper, abi: confidentialWrapperAbi, functionName: 'wrap', args: [account, TEST_TOKEN_AMOUNT], account })
      const gas = await bufferedGas(() => publicClient.estimateContractGas({ address: wrapper, abi: confidentialWrapperAbi, functionName: 'wrap', args: [account, TEST_TOKEN_AMOUNT], account }), GAS_FLOORS.wrap)
      lastHash = await walletClient.writeContract({ address: wrapper, abi: confidentialWrapperAbi, functionName: 'wrap', args: [account, TEST_TOKEN_AMOUNT], account, chain: bscTestnet, gas })
    }
    const receipt = await publicClient.waitForTransactionReceipt({ hash: lastHash })
    if (receipt.status !== 'success') throw new Error(`The ${step} transaction reverted`)
  }
  return lastHash as Hash
}