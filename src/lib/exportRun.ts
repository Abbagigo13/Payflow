import { formatUnits, type Address, type PublicClient, type WalletClient } from 'viem'
import { buildRunCsv, csvFileName, downloadCsv } from './csv'
import { revealRunAmountsOnChain } from './privatePayroll'
import { readRunSnapshot } from './verify'

/** Reads a run from the chain and downloads it as CSV. Amounts are included only when `withAmounts` is set. */
export async function exportRunCsv(params: {
  publicClient: PublicClient
  contractAddress: Address
  runId: number
  withAmounts?: { walletClient: WalletClient; account: Address }
}): Promise<void> {
  const snapshot = await readRunSnapshot(params.publicClient, params.contractAddress, params.runId)
  let amounts: Map<string, string> | undefined
  if (params.withAmounts) {
    const raw = await revealRunAmountsOnChain({
      walletClient: params.withAmounts.walletClient,
      publicClient: params.publicClient,
      contractAddress: params.contractAddress,
      account: params.withAmounts.account,
      payments: snapshot.recipients.map((recipient) => ({ recipient: recipient.address, handle: recipient.handle })),
    })
    amounts = new Map([...raw].map(([address, value]) => [address, formatUnits(value, 6)]))
  }
  const text = buildRunCsv({ runId: snapshot.runId, status: snapshot.status, recipients: snapshot.recipients, amounts })
  downloadCsv(csvFileName(snapshot.runId), text)
}
