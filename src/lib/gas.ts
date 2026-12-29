/**
 * Explicit gas limits for PayFlow transactions.
 *
 * Why: the gas estimate a wallet gets from a public BNB testnet RPC can be far too low for
 * FHE-heavy calls (and even for simple ones), which makes the transaction fail with "out of gas"
 * after it was already mined. We estimate ourselves, add a 50% cushion, never go below a safe
 * floor and never above a sane ceiling. Unused gas is refunded, so this costs nothing extra.
 */

export const GAS_CEILING = 15_000_000n

export const GAS_FLOORS = {
  createPayrollRun: 250_000n,
  approvePayrollRun: 250_000n,
  // A cancelled run that already pulled funds also returns them to the administrator.
  cancelPayrollRun: 3_000_000n,
  setOperator: 1_500_000n,
  addPayment: 3_000_000n,
  fundPayrollRun: 6_000_000n,
  openClaims: 250_000n,
  claim: 6_000_000n,
  reclaimUnclaimed: 6_000_000n,
  mint: 300_000n,
  approve: 200_000n,
  wrap: 2_500_000n,
} as const

/** estimate * 1.5, but never below `floor` and never above GAS_CEILING. */
export function withGasBuffer(estimate: bigint | undefined, floor: bigint): bigint {
  const buffered = estimate === undefined ? 0n : (estimate * 3n) / 2n
  const gas = buffered > floor ? buffered : floor
  return gas > GAS_CEILING ? GAS_CEILING : gas
}

/** Runs the estimate; if the RPC fails or answers badly, falls back to the safe floor. */
export async function bufferedGas(estimate: () => Promise<bigint>, floor: bigint): Promise<bigint> {
  let gas: bigint
  try {
    gas = withGasBuffer(await estimate(), floor)
  } catch {
    gas = withGasBuffer(undefined, floor)
  }
  // Visible in the browser console (F12) so you can see what the app asks the wallet for.
  console.info(`[PayFlow] gas limit requested from the wallet: ${gas.toString()}`)
  return gas
}