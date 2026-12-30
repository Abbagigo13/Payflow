# Integration Guide

This document explains how the frontend, wallet layer, FHEVM SDK, and `PrivatePayroll` contract integrate.

## Components

| Layer | File | Responsibility |
| --- | --- | --- |
| Chain config | `src/lib/chain.ts` | BNB testnet config, chain params, explorer URLs, short addresses |
| Wallet | `src/lib/wallet.ts` | Injected wallet connection, public client, chain switching, subscriptions |
| Contract/FHE client | `src/lib/privatePayroll.ts` | ABIs, reads, writes, encryption, decryption, event activity |
| Dashboard | `src/App.tsx` | Role state, data loading, transaction actions, UI states |
| Contract | `contracts/PrivatePayroll.sol` | Lifecycle, ACL, encrypted state, settlement |
| Token interface | `contracts/interfaces/IConfidentialToken.sol` | ERC-7984 adapter boundary |

## Configuration

Frontend `.env.local`:

```bash
VITE_PAYFLOW_PAYROLL_ADDRESS=0x...
VITE_BNB_TESTNET_RPC_URL=https://your-bnb-testnet-rpc.example
VITE_PAYFLOW_DEPLOY_BLOCK=0
VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS=0x...
VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS=0x...
```

- `VITE_PAYFLOW_PAYROLL_ADDRESS` is required for live mode.
- `VITE_BNB_TESTNET_RPC_URL` is used for viem reads and event queries.
- `VITE_PAYFLOW_DEPLOY_BLOCK` bounds event scanning for the activity feed.
- All `VITE_*` variables are public in the browser bundle.

Deploy shell variables (not frontend):

```bash
BNB_TESTNET_RPC_URL=...
BNB_TESTNET_PRIVATE_KEY=0x...
PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS=0x...
```

## Chain and wallet integration

`src/lib/chain.ts` exports:

- `payflowChain` = viem `bscTestnet`
- `payflowChainId` = `97`
- `payflowConfig` with RPC URL, explorer URL, contract addresses
- `payflowChainParams` for `wallet_addEthereumChain`
- `isPayflowChain(chainId)`
- `explorerTransactionUrl(hash)` and `explorerAddressUrl(address)`
- `shortAddress(address)`

`src/lib/wallet.ts` exports:

- `createPayflowPublicClient()` — viem public client on BNB testnet.
- `connectBrowserWallet()` — returns:
  ```ts
  {
    mode: 'wallet' | 'demo',
    address?: Address,
    chainId?: number,
    walletClient?: WalletClient,
    publicClient: PublicClient,
    onCorrectChain: boolean
  }
  ```
- `switchToPayflowChain()` — switch or add chain 97.
- `getWalletChainId()`
- `onWalletChainChanged(handler)` / `onWalletAccountsChanged(handler)` — event subscriptions returning unsubscribe functions.

Live mode in `AppShell` requires:

```ts
connected &&
walletMode === 'wallet' &&
chainOk &&
contractAddress &&
walletClient &&
publicClient
```

If the wallet is connected on the wrong chain or the contract address is missing, transaction actions are blocked with explicit toast feedback. Demo mode is used only when no injected wallet is present or no contract address is configured.

## Contract reads

`src/lib/privatePayroll.ts` exports `privatePayrollAbi` and helpers:

### `readOnChainRun(publicClient, contractAddress, runId)`

Reads:

- `getPayrollRun(runId)` → `{ status, createdAt, recipientCount, claimedCount }`
- `getRecipients(runId)` → `address[]`

Returns `OnChainPayrollRun` with status name, timestamp, counts, and recipients.

### `readOnChainRuns(publicClient, contractAddress)`

Reads `nextRunId`, loads each run, returns newest first.

### `readOnChainRecipientPayments(publicClient, contractAddress, recipient)`

Loads runs, filters to runs where `recipient` is in the recipient list, reads `hasClaimed(runId, recipient)` for each, and returns payment summaries.

### `readOnChainActivity(publicClient, contractAddress)`

Fetches contract events from `VITE_PAYFLOW_DEPLOY_BLOCK` (or `0`) to latest, sorts newest first, caps at 25, resolves block timestamps, and maps to:

```ts
{
  id: string,
  title: string,
  detail: string,
  time: string,
  icon: 'funded' | 'claimed' | 'approved',
  txHash: Hash
}
```

No event mapping includes plaintext amounts.

## Contract writes

All write helpers wait for a receipt and throw if the transaction reverted.

### Create run

```ts
createPayrollRunOnChain({ walletClient, publicClient, contractAddress, account })
```

Calls `createPayrollRun()`.

### Add encrypted payment

```ts
addPaymentOnChain({
  walletClient,
  publicClient,
  contractAddress,
  runId,
  recipient,
  amount, // bigint in token base units
  account
})
```

Flow:

1. Ensure FHEVM runtime is initialized.
2. Create FHEVM client for BSC testnet.
3. Encrypt `amount`:
   ```ts
   const encrypted = await fhevm.encryptValue({
     value: { type: 'uint64', value: amount },
     contractAddress,
     userAddress: account,
   })
   ```
4. Call `addPayment(runId, recipient, encrypted.encryptedValue, encrypted.inputProof)`.

The frontend parses the amount input as 6-decimal cUSDCMock using `parseUnits(value, 6)`.

### Approve run

Calls `approvePayrollRun(runId)`. Requires Draft with at least one recipient.

### Cancel run

Calls `cancelPayrollRun(runId)`. Requires Draft or Approved.

### Fund run

`fundPayrollRunOnChain`:

1. Reads `confidentialToken()` from `PrivatePayroll`.
2. Reads `isOperator(account, payrollAddress)` on the token.
3. If not an operator, submits `setOperator(payrollAddress, until)`.
   - `until` is 30 days from now.
   - `MAX_BYTES32` is the ERC-7984 unlimited operator sentinel (`~bytes32(0)`).
4. Submits `fundPayrollRun(runId, keccak256("payflow-funding:<runId>:<timestamp>"))`, revokes the token approval, decrypts the funded flag, and submits `openClaims` if it is true.

The contract then pulls the encrypted run total from the administrator into the contract via `confidentialTransferFrom`.

### Claim payment

`claimPaymentOnChain` calls `claim(runId)`.

The contract marks the payment claimed, increments claimed count, transfers the encrypted payment to the recipient via `confidentialTransfer`, and completes the run when all recipients have claimed.

## Authorized decryption flow

`revealPaymentOnChain` implements the Zama user-decryption request:

```ts
await ensureFhevmRuntime()
const handle = await publicClient.readContract({
  address: contractAddress,
  abi: privatePayrollAbi,
  functionName: 'getEncryptedPayment',
  args: [BigInt(runId), recipient],
})
const fhevm = createFhevmClient({ publicClient, chain: fhevmBscTestnet })
const transportKeyPair = await fhevm.generateTransportKeyPair()
const signedPermit = await signDecryptionPermit(fhevm, {
  contractAddresses: [contractAddress],
  startTimestamp: Math.floor(Date.now() / 1000),
  durationSeconds: 600,
  signerAddress: account,
  signer: walletClient,
  transportKeyPair,
})
const decrypted = await fhevm.decryptValue({
  encryptedValue: handle,
  contractAddress,
  transportKeyPair,
  signedPermit,
})
```

Notes:

- `recipient` is the payment handle owner to fetch.
- `account` is the signer/authorized decryptor (recipient self-reveal, or administrator reveal).
- The runtime is initialized once lazily with `wasmAssetLoadMode: 'embedded-base64'`.
- Amounts are formatted with `formatUnits(value, 6)` and `cUSDCMock`.

If the connected wallet is not in the contract ACL, decryption fails and the UI shows an inline error.

## Token settlement adapter

`IConfidentialToken` uses the ERC-7984 direct-transfer surface:

```solidity
function confidentialTransferFrom(
  address from,
  address to,
  externalEuint64 encryptedAmount,
  bytes calldata inputProof
) external returns (euint64);

function confidentialTransfer(
  address to,
  externalEuint64 encryptedAmount,
  bytes calldata inputProof
) external returns (euint64);
```

Existing handles are passed with the token overloads that take a `euint64` (no `inputProof`). `PrivatePayroll` grants transient ACL access via `FHE.allowTransient(handle, confidentialToken)` before calling the token.

Funding requirements:

- Administrator has confidential token balance.
- Administrator has authorized `PrivatePayroll` as an operator.
- Run is Approved.
- Run total handle is valid.

Claim requirements:

- Run is Funded.
- Caller is an existing recipient payment.
- Payment is not already claimed.
- Payroll contract holds sufficient confidential token balance from funding.

## Adding a new onchain action

1. Add the function and event to `contracts/PrivatePayroll.sol`.
2. Update `privatePayrollAbi` in `src/lib/privatePayroll.ts`.
3. Add a client helper that:
   - Calls `writeContract`.
   - Waits for `waitForTransactionReceipt`.
   - Throws if `receipt.status !== 'success'`.
   - Returns the transaction hash.
4. Add an `AppShell` action handler:
   - Guard live readiness (`ensureLiveReady`).
   - Set `busyAction`.
   - Submit transaction.
   - Show success toast with `txHash` (explorer link).
   - Refresh state with `setRefreshKey` and `syncActiveRun` if modal is open.
   - Show error toast on failure.
5. Add demo-mode fallback if the action should work without a wallet.
6. Add UI controls with pending/disabled/error states.
7. Add tests for contract behavior and privacy invariants.
8. Update this document and `architecture.md`.

## Event and UI mapping

Public events map to dashboard activity via `mapOnChainActivity` in `src/App.tsx`. Activity items can be clicked to open the transaction in BscScan.

Do not add plaintext amount fields to events. If a new event is needed, keep it to public metadata or encrypted handles only.

## Error handling

- Wallet connection cancellation → error toast.
- Wrong chain → toast prompting switch; transaction blocked.
- Missing contract address → toast prompting configuration; transaction blocked.
- Transaction revert → error toast with decoded short message.
- Reveal failure → inline error in payment card/modal.
- Onchain load failure → error toast; previous UI remains usable.
- Demo fallback → explicit demo-mode toast; never claims a real transaction happened.
