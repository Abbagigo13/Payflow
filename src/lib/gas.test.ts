import { describe, expect, it } from 'vitest'
import { bufferedGas, GAS_CEILING, GAS_FLOORS, withGasBuffer } from './gas'

describe('withGasBuffer', () => {
  it('adds a 50% cushion when the estimate is above the floor', () => {
    expect(withGasBuffer(4_000_000n, GAS_FLOORS.addPayment)).toBe(6_000_000n)
  })

  it('never goes below the floor, even for a bad (too low) estimate', () => {
    expect(withGasBuffer(42_000n, GAS_FLOORS.createPayrollRun)).toBe(GAS_FLOORS.createPayrollRun)
    expect(withGasBuffer(0n, GAS_FLOORS.claim)).toBe(GAS_FLOORS.claim)
  })

  it('uses the floor when there is no estimate', () => {
    expect(withGasBuffer(undefined, GAS_FLOORS.fundPayrollRun)).toBe(GAS_FLOORS.fundPayrollRun)
  })

  it('never exceeds the ceiling', () => {
    expect(withGasBuffer(100_000_000n, GAS_FLOORS.claim)).toBe(GAS_CEILING)
  })
})

describe('bufferedGas', () => {
  it('buffers a successful estimate', async () => {
    expect(await bufferedGas(async () => 5_000_000n, GAS_FLOORS.addPayment)).toBe(7_500_000n)
  })

  it('falls back to the floor when estimation throws', async () => {
    expect(await bufferedGas(async () => { throw new Error('rpc down') }, GAS_FLOORS.reclaimUnclaimed)).toBe(GAS_FLOORS.reclaimUnclaimed)
  })
})