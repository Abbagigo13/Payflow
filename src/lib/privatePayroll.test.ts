import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Address, Hash, PublicClient } from 'viem'
import { readOnChainActivity } from './privatePayroll'

const contract = '0x1111111111111111111111111111111111111111' as Address

function makeLog(blockNumber: bigint, logIndex: number, eventName = 'PayrollRunCreated') {
  return {
    eventName,
    args: eventName === 'PaymentClaimed'
      ? { runId: 1n, recipient: contract }
      : { runId: 1n, createdAt: 1_700_000_000n },
    blockNumber,
    logIndex,
    transactionHash: `0x${String(logIndex).padStart(64, '0')}` as Hash,
  }
}

function makeClient(options: {
  latest: bigint
  logs?: ReturnType<typeof makeLog>[]
  failTimes?: number
}) {
  let failures = options.failTimes ?? 0
  const ranges: Array<{ fromBlock: bigint; toBlock: bigint }> = []
  const getContractEvents = vi.fn(async (args: { fromBlock: bigint; toBlock: bigint }) => {
    ranges.push({ fromBlock: args.fromBlock, toBlock: args.toBlock })
    if (failures > 0) {
      failures -= 1
      throw new Error('Request exceeds defined limit')
    }
    const logs = options.logs ?? []
    return logs.filter((log) => log.blockNumber >= args.fromBlock && log.blockNumber <= args.toBlock)
  })
  const client = {
    getBlockNumber: vi.fn(async () => options.latest),
    getContractEvents,
    getBlock: vi.fn(async () => ({ timestamp: 1_700_000_000n })),
  } as unknown as PublicClient
  return { client, ranges, getContractEvents }
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('readOnChainActivity', () => {
  it('scans in windows of at most 2,000 blocks and stops after 25 events', async () => {
    vi.stubEnv('VITE_PAYFLOW_DEPLOY_BLOCK', '1000')
    const logs = Array.from({ length: 30 }, (_, index) => makeLog(9000n, index))
    const { client, ranges } = makeClient({ latest: 10000n, logs })

    const result = await readOnChainActivity(client, contract)

    expect(result).toHaveLength(25)
    expect(ranges.length).toBeLessThanOrEqual(4)
    for (const range of ranges) {
      expect(range.toBlock - range.fromBlock + 1n).toBeLessThanOrEqual(2000n)
    }
  })

  it('caps the number of scanned windows when no events exist', async () => {
    vi.stubEnv('VITE_PAYFLOW_DEPLOY_BLOCK', '0')
    const { client, ranges } = makeClient({ latest: 500000n, logs: [] })

    const result = await readOnChainActivity(client, contract)

    expect(result).toEqual([])
    expect(ranges.length).toBe(40)
    expect(ranges[0].toBlock).toBe(500000n)
    expect(ranges[ranges.length - 1].toBlock).toBeLessThan(ranges[0].toBlock)
    for (const range of ranges) {
      expect(range.toBlock - range.fromBlock + 1n).toBeLessThanOrEqual(2000n)
    }
  })

  it('retries a failed RPC request and then succeeds', async () => {
    vi.stubEnv('VITE_PAYFLOW_DEPLOY_BLOCK', '9000')
    const { client, getContractEvents } = makeClient({
      latest: 10000n,
      logs: [makeLog(9500n, 0, 'PaymentClaimed')],
      failTimes: 2,
    })

    const result = await readOnChainActivity(client, contract)

    expect(getContractEvents).toHaveBeenCalledTimes(3)
    expect(result).toHaveLength(1)
    expect(result[0].title).toBe('Payment claimed')
  })
})
