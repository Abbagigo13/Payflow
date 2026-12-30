import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

import { network } from 'hardhat'
import { zeroHash } from 'viem'

void describe('PrivatePayroll', async function () {
  const connection = await network.create()
  const { fhevm, viem } = connection
  const [administrator, recipientA, recipientB, outsider] = await viem.getWalletClients()

  async function deploy(mintAmount = 1_000_000) {
    const token = await viem.deployContract('MockConfidentialToken')
    const mintEncrypted = await encryptedAmount(token.address, administrator.account.address, mintAmount)
    await token.write.mint([administrator.account.address, mintEncrypted.externalEuint64, mintEncrypted.inputProof])
    const payroll = await viem.deployContract('PrivatePayroll', [administrator.account.address, token.address])
    const publicClient = await viem.getPublicClient()
    const latestBlock = await publicClient.getBlock()
    const until = latestBlock.timestamp + 86_400n
    await token.write.setOperator([payroll.address, Number(until)])
    return payroll
  }

  async function encryptedAmount(contractAddress: `0x${string}`, userAddress: `0x${string}`, value: number | bigint) {
    return fhevm.helpers.encryptUint64({ value, contractAddress, userAddress })
  }

  type PayrollContract = Awaited<ReturnType<typeof deploy>>

  const FUNDING_REF = '0x706179666c6f772d64656d6f2d66756e64696e672d7265660000000000000000'

  async function tokenOf(payroll: PayrollContract) {
    const tokenAddress = (await payroll.read.confidentialToken()) as `0x${string}`
    return viem.getContractAt('MockConfidentialToken', tokenAddress)
  }

  async function clearBalance(token: Awaited<ReturnType<typeof tokenOf>>, holder: `0x${string}`) {
    const handle = (await token.read.confidentialBalanceOf([holder])) as `0x${string}`
    return fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: token.address, userAddress: holder })
  }

  /** Pulls the run total, then opens claims (what the app does once the funded flag decrypts to true). */
  async function fundAndOpen(payroll: PayrollContract, runId: bigint) {
    await payroll.write.fundPayrollRun([runId, FUNDING_REF])
    await payroll.write.openClaims([runId])
  }

  async function increaseTime(seconds: number) {
    await connection.provider.request({ method: 'evm_increaseTime', params: [seconds] })
    await connection.provider.request({ method: 'evm_mine', params: [] })
  }

  async function clearPayment(payroll: PayrollContract, runId: bigint, recipient: `0x${string}`) {
    const handle = (await payroll.read.getEncryptedPayment([runId, recipient])) as `0x${string}`
    return fhevm.helpers.decryptUint64({ euint64: handle, contractAddress: payroll.address, userAddress: recipient })
  }

  async function clearFundedFlag(payroll: PayrollContract, runId: bigint, userAddress: `0x${string}`) {
    const flag = (await payroll.read.getFundedFlag([runId])) as `0x${string}`
    return fhevm.helpers.decryptBool({ ebool: flag, contractAddress: payroll.address, userAddress })
  }

  it('starts with no payroll runs', async function () {
    const payroll = await deploy()
    assert.equal(await payroll.read.nextRunId(), 0n)
  })

  it('stores encrypted payment values and grants access to the recipient and administrator', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 2400)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])

    const handle = (await payroll.read.getEncryptedPayment([0n, recipientA.account.address])) as `0x${string}`
    assert.notEqual(handle, zeroHash)

    const recipientValue = await fhevm.helpers.decryptUint64({
      euint64: handle,
      contractAddress: payroll.address,
      userAddress: recipientA.account.address,
    })
    assert.equal(recipientValue, 2400n)

    const administratorValue = await fhevm.helpers.decryptUint64({
      euint64: handle,
      contractAddress: payroll.address,
      userAddress: administrator.account.address,
    })
    assert.equal(administratorValue, 2400n)

    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: handle,
        contractAddress: payroll.address,
        userAddress: outsider.account.address,
      }),
    )

    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: handle,
        contractAddress: payroll.address,
        userAddress: recipientB.account.address,
      }),
    )
  })

  it('keeps recipient payments isolated from other recipients', async function () {
    const payroll = await deploy()
    const amountA = await encryptedAmount(payroll.address, administrator.account.address, 5100)
    const amountB = await encryptedAmount(payroll.address, administrator.account.address, 9200)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, amountA.externalEuint64, amountA.inputProof])
    await payroll.write.addPayment([0n, recipientB.account.address, amountB.externalEuint64, amountB.inputProof])

    const handleA = (await payroll.read.getEncryptedPayment([0n, recipientA.account.address])) as `0x${string}`
    const handleB = (await payroll.read.getEncryptedPayment([0n, recipientB.account.address])) as `0x${string}`

    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: handleA,
        contractAddress: payroll.address,
        userAddress: recipientB.account.address,
      }),
    )
    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: handleB,
        contractAddress: payroll.address,
        userAddress: recipientA.account.address,
      }),
    )
  })

  it('locks payment changes after approval and funding', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 1000)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])

    await assert.rejects(
      payroll.write.addPayment([0n, recipientB.account.address, encrypted.externalEuint64, encrypted.inputProof]),
    )

    await fundAndOpen(payroll, 0n)
    const run = (await payroll.read.getPayrollRun([0n])) as { status: number }
    assert.equal(run.status, 2)
  })

  it('allows only the intended recipient to claim and rejects a second claim', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 7500)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await fundAndOpen(payroll, 0n)
    const outsiderPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: outsider } })
    const recipientPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    await assert.rejects(() => outsiderPayroll.write.claim([0n]))
    await recipientPayroll.write.claim([0n])
    await assert.rejects(() => recipientPayroll.write.claim([0n]))

    assert.equal(await payroll.read.hasClaimed([0n, recipientA.account.address]), true)
    const run = (await payroll.read.getPayrollRun([0n])) as { status: number }
    assert.equal(run.status, 3)
  })

  it('rejects non-administrator lifecycle actions', async function () {
    const payroll = await deploy()
    const outsiderPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: outsider } })
    await assert.rejects(() => outsiderPayroll.write.createPayrollRun())
    await assert.rejects(() => outsiderPayroll.write.cancelPayrollRun([0n]))
  })

  it('prevents claims from cancelled runs and blocks cancelling funded runs', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 4200)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await payroll.write.cancelPayrollRun([0n])

    await assert.rejects(
      payroll.write.fundPayrollRun([0n, '0x706179666c6f772d64656d6f2d66756e64696e672d7265660000000000000000']),
    )

    const recipientPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    await assert.rejects(() => recipientPayroll.write.claim([0n]))

    const fundedPayroll = await deploy()
    const fundedEncrypted = await encryptedAmount(fundedPayroll.address, administrator.account.address, 4200)
    await fundedPayroll.write.createPayrollRun()
    await fundedPayroll.write.addPayment([0n, recipientA.account.address, fundedEncrypted.externalEuint64, fundedEncrypted.inputProof])
    await fundedPayroll.write.approvePayrollRun([0n])
    await fundAndOpen(fundedPayroll, 0n)
    await assert.rejects(() => fundedPayroll.write.cancelPayrollRun([0n]))
  })

  it('enforces payroll lifecycle ordering and immutable approved runs', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 1200)

    await payroll.write.createPayrollRun()
    await assert.rejects(() => payroll.write.approvePayrollRun([0n]))

    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await assert.rejects(() => payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof]))
    await assert.rejects(
      payroll.write.fundPayrollRun([0n, '0x706179666c6f772d64656d6f2d66756e64696e672d7265660000000000000000']),
    )

    await payroll.write.approvePayrollRun([0n])
    await assert.rejects(() => payroll.write.approvePayrollRun([0n]))
    await assert.rejects(
      payroll.write.addPayment([0n, recipientB.account.address, encrypted.externalEuint64, encrypted.inputProof]),
    )
  })

  it('settles encrypted tokens on funding and claim without double spending', async function () {
    const payroll = await deploy()
    const tokenAddress = (await payroll.read.confidentialToken()) as `0x${string}`
    const token = await viem.getContractAt('MockConfidentialToken', tokenAddress)
    const encryptedA = await encryptedAmount(payroll.address, administrator.account.address, 4000)
    const encryptedB = await encryptedAmount(payroll.address, administrator.account.address, 6000)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encryptedA.externalEuint64, encryptedA.inputProof])
    await payroll.write.addPayment([0n, recipientB.account.address, encryptedB.externalEuint64, encryptedB.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await fundAndOpen(payroll, 0n)
    const adminBalanceHandle = (await token.read.confidentialBalanceOf([administrator.account.address])) as `0x${string}`
    const adminBalance = await fhevm.helpers.decryptUint64({
      euint64: adminBalanceHandle,
      contractAddress: token.address,
      userAddress: administrator.account.address,
    })
    assert.equal(adminBalance, 990_000n)

    const recipientPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    await recipientPayroll.write.claim([0n])
    await assert.rejects(() => recipientPayroll.write.claim([0n]))

    const recipientBalanceHandle = (await token.read.confidentialBalanceOf([recipientA.account.address])) as `0x${string}`
    const recipientBalance = await fhevm.helpers.decryptUint64({
      euint64: recipientBalanceHandle,
      contractAddress: token.address,
      userAddress: recipientA.account.address,
    })
    assert.equal(recipientBalance, 4000n)

    await assert.rejects(
      fhevm.helpers.decryptUint64({
        euint64: recipientBalanceHandle,
        contractAddress: token.address,
        userAddress: recipientB.account.address,
      }),
    )
  })

  it('requires the administrator to authorize the payroll contract as token operator', async function () {
    const token = await viem.deployContract('MockConfidentialToken')
    const mintEncrypted = await encryptedAmount(token.address, administrator.account.address, 100_000)
    await token.write.mint([administrator.account.address, mintEncrypted.externalEuint64, mintEncrypted.inputProof])
    const payroll = await viem.deployContract('PrivatePayroll', [administrator.account.address, token.address])
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 5000)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await assert.rejects(
      payroll.write.fundPayrollRun([0n, '0x706179666c6f772d64656d6f2d66756e64696e672d7265660000000000000000']),
    )
  })

  it('flags a fully funded run as funded (administrator can decrypt the flag)', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 4000)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await fundAndOpen(payroll, 0n)
    assert.equal(await clearFundedFlag(payroll, 0n, administrator.account.address), true)
  })

  it('does not revert when the administrator balance is too low, keeps the run Approved and flags it as not funded', async function () {
    const payroll = await deploy(1_000)
    const token = await tokenOf(payroll)
    const encryptedA = await encryptedAmount(payroll.address, administrator.account.address, 4000)
    const encryptedB = await encryptedAmount(payroll.address, administrator.account.address, 6000)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encryptedA.externalEuint64, encryptedA.inputProof])
    await payroll.write.addPayment([0n, recipientB.account.address, encryptedB.externalEuint64, encryptedB.inputProof])
    await payroll.write.approvePayrollRun([0n])

    // ERC-7984 never reverts on an insufficient balance, so funding "succeeds" but moves nothing.
    await payroll.write.fundPayrollRun([0n, FUNDING_REF])

    assert.equal(await payroll.read.isFundingSubmitted([0n]), true)
    assert.equal(await clearBalance(token, administrator.account.address), 1_000n)
    assert.equal(await clearFundedFlag(payroll, 0n, administrator.account.address), false)
    await assert.rejects(clearFundedFlag(payroll, 0n, outsider.account.address))

    // The run did not burn: it is still Approved and recipients can not claim (and so can not waste their claim).
    const run = (await payroll.read.getPayrollRun([0n])) as { status: number }
    assert.equal(run.status, 1)
    const recipientPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    await assert.rejects(() => recipientPayroll.write.claim([0n]))
    assert.equal(await payroll.read.hasClaimed([0n, recipientA.account.address]), false)
  })

  it('lets the administrator top up and fund again after a failed funding, without double charging', async function () {
    const payroll = await deploy(1_000)
    const token = await tokenOf(payroll)
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 4000)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await payroll.write.fundPayrollRun([0n, FUNDING_REF])
    assert.equal(await clearFundedFlag(payroll, 0n, administrator.account.address), false)

    const topUp = await encryptedAmount(token.address, administrator.account.address, 9_000)
    await token.write.mint([administrator.account.address, topUp.externalEuint64, topUp.inputProof])

    await payroll.write.fundPayrollRun([0n, FUNDING_REF])
    assert.equal(await clearFundedFlag(payroll, 0n, administrator.account.address), true)
    assert.equal(await clearBalance(token, administrator.account.address), 6_000n)

    // A repeated call must not pull the total a second time.
    await payroll.write.fundPayrollRun([0n, FUNDING_REF])
    assert.equal(await clearFundedFlag(payroll, 0n, administrator.account.address), true)
    assert.equal(await clearBalance(token, administrator.account.address), 6_000n)

    await payroll.write.openClaims([0n])
    const recipientPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    await recipientPayroll.write.claim([0n])
    assert.equal(await clearBalance(token, recipientA.account.address), 4000n)
  })

  it('only lets the administrator open claims, and only after funding was submitted', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 1000)
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await assert.rejects(() => payroll.write.openClaims([0n]))
    await payroll.write.approvePayrollRun([0n])
    await assert.rejects(() => payroll.write.openClaims([0n]))
    await payroll.write.fundPayrollRun([0n, FUNDING_REF])
    const outsiderPayroll = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: outsider } })
    await assert.rejects(() => outsiderPayroll.write.openClaims([0n]))
    await payroll.write.openClaims([0n])
    await assert.rejects(() => payroll.write.openClaims([0n]))
    await assert.rejects(() => payroll.write.fundPayrollRun([0n, FUNDING_REF]))
  })

  it('returns the held funds to the administrator when a submitted run is cancelled', async function () {
    const payroll = await deploy()
    const token = await tokenOf(payroll)
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 4000)
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await payroll.write.fundPayrollRun([0n, FUNDING_REF])
    assert.equal(await clearBalance(token, administrator.account.address), 996_000n)

    await payroll.write.cancelPayrollRun([0n])
    assert.equal(await clearBalance(token, administrator.account.address), 1_000_000n)
    const run = (await payroll.read.getPayrollRun([0n])) as { status: number }
    assert.equal(run.status, 4)
    await assert.rejects(() => payroll.write.openClaims([0n]))
  })

  it('never lets an underfunded run spend tokens that belong to another run', async function () {
    const payroll = await deploy(6_000)
    const token = await tokenOf(payroll)
    const amountA = await encryptedAmount(payroll.address, administrator.account.address, 5000)
    const amountB = await encryptedAmount(payroll.address, administrator.account.address, 4000)

    // Run 0 is fully funded (5000 of the administrator's 6000).
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, amountA.externalEuint64, amountA.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await fundAndOpen(payroll, 0n)

    // Run 1 needs 4000 but only 1000 is left, so nothing is moved and claims stay closed.
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([1n, recipientB.account.address, amountB.externalEuint64, amountB.inputProof])
    await payroll.write.approvePayrollRun([1n])
    await payroll.write.fundPayrollRun([1n, FUNDING_REF])

    assert.equal(await clearFundedFlag(payroll, 0n, administrator.account.address), true)
    assert.equal(await clearFundedFlag(payroll, 1n, administrator.account.address), false)

    // Even if the administrator opens claims anyway, run 1 pays 0 and can not take run 0's pool.
    await payroll.write.openClaims([1n])
    const payrollAsB = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientB } })
    await payrollAsB.write.claim([1n])
    assert.equal(await clearBalance(token, recipientB.account.address), 0n)

    // Recipient A (fully funded run) still receives the full 5000.
    const payrollAsA = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    await payrollAsA.write.claim([0n])
    assert.equal(await clearBalance(token, recipientA.account.address), 5000n)
  })

  it('never emits plaintext payment amounts in events', async function () {
    const artifactUrl = new URL('../artifacts/contracts/PrivatePayroll.sol/PrivatePayroll.json', import.meta.url)
    const artifact = JSON.parse(readFileSync(artifactUrl, 'utf8')) as {
      abi: Array<{ type: string; name?: string; inputs?: Array<{ name?: string; type: string }> }>
    }
    const events = artifact.abi.filter((item) => item.type === 'event')
    assert.ok(events.length > 0)
    for (const event of events) {
      for (const input of event.inputs ?? []) {
        assert.doesNotMatch(input.name ?? '', /amount|value|salary|paymentAmount/i)
      }
    }

    const payroll = await deploy()
    const publicClient = await viem.getPublicClient()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 7500)
    await payroll.write.createPayrollRun()
    const hash = await payroll.write.addPayment([
      0n,
      recipientA.account.address,
      encrypted.externalEuint64,
      encrypted.inputProof,
    ])
    const receipt = await publicClient.waitForTransactionReceipt({ hash })
    const addedLogs = receipt.logs.filter((log) => log.address.toLowerCase() === payroll.address.toLowerCase())
    assert.ok(addedLogs.length > 0)
    for (const log of addedLogs) {
      assert.equal(log.data, '0x')
    }
  })

  it('stores a payment as 0 instead of letting the encrypted run total overflow', async function () {
    const payroll = await deploy()
    const huge = 2n ** 64n - 10n
    const encryptedHuge = await encryptedAmount(payroll.address, administrator.account.address, huge)
    const encryptedSmall = await encryptedAmount(payroll.address, administrator.account.address, 100)
    const encryptedFive = await encryptedAmount(payroll.address, administrator.account.address, 5)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encryptedHuge.externalEuint64, encryptedHuge.inputProof])
    // 100 would push the total past the largest uint64, so it is stored as 0 (and must not revert).
    await payroll.write.addPayment([0n, recipientB.account.address, encryptedSmall.externalEuint64, encryptedSmall.inputProof])
    // 5 still fits.
    await payroll.write.addPayment([0n, outsider.account.address, encryptedFive.externalEuint64, encryptedFive.inputProof])

    assert.equal(await clearPayment(payroll, 0n, recipientA.account.address), huge)
    assert.equal(await clearPayment(payroll, 0n, recipientB.account.address), 0n)
    assert.equal(await clearPayment(payroll, 0n, outsider.account.address), 5n)

    const totalHandle = (await payroll.read.getEncryptedTotal([0n])) as `0x${string}`
    const total = await fhevm.helpers.decryptUint64({
      euint64: totalHandle,
      contractAddress: payroll.address,
      userAddress: administrator.account.address,
    })
    assert.equal(total, huge + 5n)
  })

  it('closes claims after the claim window and lets the administrator reclaim only the unclaimed funds', async function () {
    const payroll = await deploy()
    const token = await tokenOf(payroll)
    const publicClient = await viem.getPublicClient()
    const encryptedA = await encryptedAmount(payroll.address, administrator.account.address, 4000)
    const encryptedB = await encryptedAmount(payroll.address, administrator.account.address, 6000)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encryptedA.externalEuint64, encryptedA.inputProof])
    await payroll.write.addPayment([0n, recipientB.account.address, encryptedB.externalEuint64, encryptedB.inputProof])
    await payroll.write.approvePayrollRun([0n])

    await payroll.write.fundPayrollRun([0n, FUNDING_REF])
    const fundHash = await payroll.write.openClaims([0n])
    const fundReceipt = await publicClient.waitForTransactionReceipt({ hash: fundHash })
    const fundBlock = await publicClient.getBlock({ blockNumber: fundReceipt.blockNumber })
    const claimWindow = (await payroll.read.CLAIM_WINDOW()) as bigint
    assert.equal(claimWindow, 90n * 86_400n)
    assert.equal((await payroll.read.getClaimDeadline([0n])) as bigint, fundBlock.timestamp + claimWindow)

    const payrollAsA = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    const payrollAsB = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientB } })
    const payrollAsOutsider = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: outsider } })

    // Too early to reclaim, and only the administrator may ever reclaim.
    await assert.rejects(() => payroll.write.reclaimUnclaimed([0n]))
    await assert.rejects(() => payrollAsOutsider.write.reclaimUnclaimed([0n]))

    await payrollAsA.write.claim([0n])
    assert.equal(await clearBalance(token, recipientA.account.address), 4000n)

    await increaseTime(91 * 86_400)

    // Recipient B missed the window.
    await assert.rejects(() => payrollAsB.write.claim([0n]))

    await payroll.write.reclaimUnclaimed([0n])
    const run = (await payroll.read.getPayrollRun([0n])) as { status: number }
    assert.equal(run.status, 5)

    // 1,000,000 minted - 4,000 paid to A = 996,000. B's 6,000 came back to the administrator.
    assert.equal(await clearBalance(token, administrator.account.address), 996_000n)
    assert.equal(await clearBalance(token, recipientA.account.address), 4000n)

    // Nothing can be claimed or reclaimed again.
    await assert.rejects(() => payrollAsB.write.claim([0n]))
    await assert.rejects(() => payroll.write.reclaimUnclaimed([0n]))
  })

  it('does not allow reclaiming a run that was fully claimed', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 2500)

    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await fundAndOpen(payroll, 0n)
    const payrollAsA = await viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet: recipientA } })
    await payrollAsA.write.claim([0n])

    await increaseTime(91 * 86_400)
    await assert.rejects(() => payroll.write.reclaimUnclaimed([0n]))
  })

  it('reclaiming an underfunded run returns nothing and never touches another run funds', async function () {
    const payroll = await deploy(6_000)
    const token = await tokenOf(payroll)
    const amountA = await encryptedAmount(payroll.address, administrator.account.address, 5000)
    const amountB = await encryptedAmount(payroll.address, administrator.account.address, 4000)

    // Run 0 is fully funded: 5000 of the administrator's 6000.
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, amountA.externalEuint64, amountA.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await fundAndOpen(payroll, 0n)
    // Run 1 needs 4000 but only 1000 is left, so funding moves nothing.
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([1n, recipientB.account.address, amountB.externalEuint64, amountB.inputProof])
    await payroll.write.approvePayrollRun([1n])
    await payroll.write.fundPayrollRun([1n, FUNDING_REF])
    await payroll.write.openClaims([1n])
    await increaseTime(91 * 86_400)

    // Reclaiming the underfunded run must not pull run 0's 5000 out of the contract.
    await payroll.write.reclaimUnclaimed([1n])
    assert.equal(await clearBalance(token, administrator.account.address), 1_000n)

    // Run 0 still holds its full 5000 and gives it all back.
    await payroll.write.reclaimUnclaimed([0n])
    assert.equal(await clearBalance(token, administrator.account.address), 6_000n)
  })

  const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as const

  /** One funded run with two recipients (4000 and 6000), claims open. */
  async function fundedTwoRecipientRun() {
    const payroll = await deploy()
    const amountA = await encryptedAmount(payroll.address, administrator.account.address, 4000)
    const amountB = await encryptedAmount(payroll.address, administrator.account.address, 6000)
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, amountA.externalEuint64, amountA.inputProof])
    await payroll.write.addPayment([0n, recipientB.account.address, amountB.externalEuint64, amountB.inputProof])
    await payroll.write.approvePayrollRun([0n])
    await fundAndOpen(payroll, 0n)
    return payroll
  }

  async function asWallet(payroll: PayrollContract, wallet: typeof outsider) {
    return viem.getContractAt('PrivatePayroll', payroll.address, { client: { wallet } })
  }

  it('lets a non-participant decrypt neither a payment, the run total, the funded flag nor the unclaimed amount', async function () {
    const payroll = await fundedTwoRecipientRun()
    const payment = (await payroll.read.getEncryptedPayment([0n, recipientA.account.address])) as `0x${string}`
    const total = (await payroll.read.getEncryptedTotal([0n])) as `0x${string}`
    const flag = (await payroll.read.getFundedFlag([0n])) as `0x${string}`
    const unclaimed = (await payroll.read.getEncryptedUnclaimed([0n])) as `0x${string}`
    const userAddress = outsider.account.address

    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: payment, contractAddress: payroll.address, userAddress }))
    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: total, contractAddress: payroll.address, userAddress }))
    await assert.rejects(fhevm.helpers.decryptBool({ ebool: flag, contractAddress: payroll.address, userAddress }))
    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: unclaimed, contractAddress: payroll.address, userAddress }))
  })

  it('lets a recipient decrypt neither another recipient payment nor the run-level values', async function () {
    const payroll = await fundedTwoRecipientRun()
    const paymentB = (await payroll.read.getEncryptedPayment([0n, recipientB.account.address])) as `0x${string}`
    const total = (await payroll.read.getEncryptedTotal([0n])) as `0x${string}`
    const flag = (await payroll.read.getFundedFlag([0n])) as `0x${string}`
    const unclaimed = (await payroll.read.getEncryptedUnclaimed([0n])) as `0x${string}`
    const userAddress = recipientA.account.address

    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: paymentB, contractAddress: payroll.address, userAddress }))
    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: total, contractAddress: payroll.address, userAddress }))
    await assert.rejects(fhevm.helpers.decryptBool({ ebool: flag, contractAddress: payroll.address, userAddress }))
    await assert.rejects(fhevm.helpers.decryptUint64({ euint64: unclaimed, contractAddress: payroll.address, userAddress }))
  })

  it('lets the recipient and the administrator decrypt a payment, and the administrator the run-level values', async function () {
    const payroll = await fundedTwoRecipientRun()
    const admin = administrator.account.address

    assert.equal(await clearPayment(payroll, 0n, recipientA.account.address), 4000n)
    assert.equal(await clearPayment(payroll, 0n, recipientB.account.address), 6000n)
    const paymentA = (await payroll.read.getEncryptedPayment([0n, recipientA.account.address])) as `0x${string}`
    assert.equal(
      await fhevm.helpers.decryptUint64({ euint64: paymentA, contractAddress: payroll.address, userAddress: admin }),
      4000n,
    )

    const total = (await payroll.read.getEncryptedTotal([0n])) as `0x${string}`
    assert.equal(await fhevm.helpers.decryptUint64({ euint64: total, contractAddress: payroll.address, userAddress: admin }), 10_000n)
    assert.equal(await clearFundedFlag(payroll, 0n, admin), true)
    const unclaimed = (await payroll.read.getEncryptedUnclaimed([0n])) as `0x${string}`
    assert.equal(await fhevm.helpers.decryptUint64({ euint64: unclaimed, contractAddress: payroll.address, userAddress: admin }), 10_000n)
  })

  it('rejects a duplicate recipient, a zero-address recipient, a payment after approval and approving an empty run', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 1000)

    await payroll.write.createPayrollRun()
    await assert.rejects(() => payroll.write.approvePayrollRun([0n]), /InvalidStatus/)

    await assert.rejects(
      () => payroll.write.addPayment([0n, ZERO_ADDRESS, encrypted.externalEuint64, encrypted.inputProof]),
      /InvalidRecipient/,
    )

    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await assert.rejects(
      () => payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof]),
      /DuplicateRecipient/,
    )

    await payroll.write.approvePayrollRun([0n])
    await assert.rejects(
      () => payroll.write.addPayment([0n, recipientB.account.address, encrypted.externalEuint64, encrypted.inputProof]),
      /InvalidStatus/,
    )
  })

  it('reverts every administrator-only function for a non-administrator', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 1000)
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])

    const asOutsider = await asWallet(payroll, outsider)
    const asRecipient = await asWallet(payroll, recipientA)
    const calls: Array<[string, (contract: typeof asOutsider) => Promise<unknown>]> = [
      ['createPayrollRun', (contract) => contract.write.createPayrollRun()],
      ['addPayment', (contract) => contract.write.addPayment([0n, recipientB.account.address, encrypted.externalEuint64, encrypted.inputProof])],
      ['approvePayrollRun', (contract) => contract.write.approvePayrollRun([0n])],
      ['fundPayrollRun', (contract) => contract.write.fundPayrollRun([0n, FUNDING_REF])],
      ['openClaims', (contract) => contract.write.openClaims([0n])],
      ['reclaimUnclaimed', (contract) => contract.write.reclaimUnclaimed([0n])],
      ['cancelPayrollRun', (contract) => contract.write.cancelPayrollRun([0n])],
    ]
    for (const [name, call] of calls) {
      await assert.rejects(() => call(asOutsider), /NotAdministrator/, `${name} must revert for an outsider`)
      await assert.rejects(() => call(asRecipient), /NotAdministrator/, `${name} must revert for a recipient`)
    }
  })

  it('rejects a claim before claims are opened, even after funding was submitted', async function () {
    const payroll = await deploy()
    const encrypted = await encryptedAmount(payroll.address, administrator.account.address, 2000)
    await payroll.write.createPayrollRun()
    await payroll.write.addPayment([0n, recipientA.account.address, encrypted.externalEuint64, encrypted.inputProof])
    await payroll.write.approvePayrollRun([0n])
    const asRecipient = await asWallet(payroll, recipientA)

    await assert.rejects(() => asRecipient.write.claim([0n]), /InvalidStatus/)
    await payroll.write.fundPayrollRun([0n, FUNDING_REF])
    await assert.rejects(() => asRecipient.write.claim([0n]), /InvalidStatus/)
    assert.equal(await payroll.read.hasClaimed([0n, recipientA.account.address]), false)
  })

  it('rejects a double claim, a claim after the deadline, cancelling after claims opened and an early reclaim', async function () {
    const payroll = await fundedTwoRecipientRun()
    const asA = await asWallet(payroll, recipientA)
    const asB = await asWallet(payroll, recipientB)

    await assert.rejects(() => payroll.write.cancelPayrollRun([0n]), /InvalidStatus/)
    await assert.rejects(() => payroll.write.reclaimUnclaimed([0n]), /ClaimWindowOpen/)

    await asA.write.claim([0n])
    await assert.rejects(() => asA.write.claim([0n]), /AlreadyClaimed/)

    await increaseTime(91 * 86_400)
    await assert.rejects(() => asB.write.claim([0n]), /ClaimWindowClosed/)
  })
})
