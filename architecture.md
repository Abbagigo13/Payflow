# Architecture

## Overview

PayFlow Private is a two-layer system:

1. **Frontend:** static Vite + React + TypeScript application with a marketing landing page and an operational dashboard.
2. **Contract layer:** Hardhat 3 project containing Solidity contracts built with Zama FHEVM and targeting BNB Smart Chain testnet.

The frontend reads public state and events from the contract, submits wallet transactions for lifecycle actions, encrypts payment inputs through `@fhevm/sdk`, and requests authorized decryptions with signed user-decryption permits. The contract enforces permissions and settlement state onchain.

```mermaid
flowchart LR
  subgraph Browser
    UI[React Landing + Dashboard]
    W[Injected Wallet]
    SDK[@fhevm/sdk viem adapter]
    V[viem Public + Wallet Clients]
  end

  subgraph BNB[BNB Smart Chain Testnet]
    P[PrivatePayroll.sol]
    T[ERC-7984 Confidential Token]
  end

  UI --> V
  V --> W
  UI --> SDK
  SDK -->|encrypted inputs / decrypt permits| P
  V -->|reads, events, transactions| P
  P -->|confidentialTransferFrom / confidentialTransfer| T
```

## Repository structure

```text
contracts/
  PrivatePayroll.sol              Payroll lifecycle, encrypted records, settlement
  interfaces/IConfidentialToken.sol  Minimal ERC-7984 settlement interface
  mocks/MockConfidentialToken.sol Local FHEVM test token
scripts/
  deploy-private-payroll.ts       BNB testnet deploy script
test/
  PrivatePayroll.ts               Security-critical contract tests
src/
  main.tsx                        React entrypoint
  App.tsx                         Dashboard shell, admin/recipient views, shared UI
  LandingPage.tsx                 Marketing landing page
  styles.css                      Global tokens, landing `lp-*` styles, dashboard styles
  vite-env.d.ts                   Vite env typings
  lib/
    chain.ts                      BNB testnet config, explorer helpers, address formatting
    wallet.ts                     Wallet connection, chain switching, subscriptions
    privatePayroll.ts             ABI, contract reads/writes, FHE encrypt/decrypt, events
docs/
  phase-2-deployment.md           Deployment runbook
  zama-sources.md                 Reference links
hardhat.config.ts                 Hardhat 3 + FHEVM plugin + BNB testnet network
```

## Frontend architecture

### Routing

The app uses path selection in `src/App.tsx`:

- `/` (or any non-`/app` path) renders `LandingPage` from `src/LandingPage.tsx`.
- `/app` renders `AppShell` from `src/App.tsx`.

There is no server-side router; this is a static SPA.

### Landing page

`src/LandingPage.tsx` is self-contained and uses scoped `lp-*` CSS classes. It includes:

- Dark hero with animated encrypted payroll chart.
- Problem/solution comparison.
- Dark features section.
- Four-step workflow.
- Architecture diagram.
- Documentation resource cards.
- Getting-started terminal panel.
- FAQ accordion.
- Dark CTA and footer.

All content is static; no wallet or contract calls happen on the landing page.

### Dashboard shell

`AppShell` in `src/App.tsx` owns:

- Wallet connection state (`connected`, `walletMode`, `walletAddress`, `walletClient`, `publicClient`, `chainOk`).
- Role state (`admin` / `recipient`).
- Dashboard data (`runs`, `activities`, `payments`).
- Action busy state and toast state.
- Onchain loading and refresh key.
- Run detail modal state.

Shared visual primitives remain in `src/App.tsx`: `BrandMark`, `IconBox`, `PrivacyBadge`, `StatusBadge`, `Button`, `MetricCard`, etc.

### Wallet layer (`src/lib/wallet.ts`)

Responsibilities:

- `createPayflowPublicClient()` creates a viem public client for BNB testnet using `VITE_BNB_TESTNET_RPC_URL` or a public fallback.
- `connectBrowserWallet()`:
  - Returns demo mode if `window.ethereum` is absent or no account is returned.
  - Creates a viem wallet client with the injected transport.
  - Reads address and chain ID.
  - Returns `onCorrectChain` based on chain ID 97.
- `switchToPayflowChain()` calls `wallet_switchEthereumChain`; if the chain is missing (`4902`), calls `wallet_addEthereumChain`.
- `onWalletChainChanged` and `onWalletAccountsChanged` subscribe to injected provider events.
- Private keys never enter the frontend.

### Contract/FHE client layer (`src/lib/privatePayroll.ts`)

Responsibilities:

- Export `privatePayrollAbi` and `confidentialTokenAbi`.
- Read onchain state:
  - `readOnChainRun`
  - `readOnChainRuns` (uses `nextRunId`, reverses to newest first)
  - `readOnChainRecipientPayments` (filters runs by recipient, reads `hasClaimed`)
  - `readOnChainActivity` (fetches contract events from deploy block, maps public metadata, fetches block timestamps, caps to 25 recent events)
- Write transactions:
  - `createPayrollRunOnChain`
  - `addPaymentOnChain` (encrypts `uint64` amount via SDK, then calls `addPayment`)
  - `approvePayrollRunOnChain`
  - `cancelPayrollRunOnChain`
  - `fundPayrollRunOnChain` (checks token operator, submits `setOperator` if needed, then `fundPayrollRun`)
  - `claimPaymentOnChain`
- FHE decryption:
  - Lazy `ensureFhevmRuntime()` configures `@fhevm/sdk` with `wasmAssetLoadMode: 'embedded-base64'` and initializes runtime once.
  - `revealPaymentOnChain` reads encrypted handle with `getEncryptedPayment`, creates an FHEVM client, generates a transport key pair, signs a decryption permit with the connected wallet, and calls `decryptValue`.
- Wait for transaction receipts and throw descriptive errors on reverted transactions.

### Frontend data modes

**Demo mode** is active when:

- No injected wallet exists (connect wallet falls back to demo), or
- No `VITE_PAYFLOW_PAYROLL_ADDRESS` is configured.

Demo mode uses in-memory runs/payments/activities and simulates create/add/approve/fund/cancel/claim/reveal locally.

**Live mode** is active when:

- Connected with an injected wallet on chain ID 97,
- `VITE_PAYFLOW_PAYROLL_ADDRESS` is configured,
- Wallet and public clients are available.

Live mode:

- Admin loads runs and activity from the contract.
- Recipient loads runs where their wallet is a recipient.
- Actions submit real transactions and refresh onchain state.
- Reveal requests a signed Zama decryption.
- Wrong network or missing contract address blocks live actions with an explicit message.

### Dashboard state and actions

```mermaid
sequenceDiagram
  participant A as Admin UI
  participant W as Wallet
  participant P as PrivatePayroll
  participant T as Confidential Token

  A->>W: createPayrollRun()
  A->>W: encrypt amount + addPayment()
  W->>P: addPayment(runId, recipient, handle, proof)
  P->>P: store euint64, update encrypted total, grant ACL
  A->>W: approvePayrollRun(runId)
  A->>W: setOperator(payroll, until)
  W->>T: setOperator(...)
  A->>W: fundPayrollRun(runId, fundingRef)
  W->>P: fundPayrollRun(...)
  P->>T: confidentialTransferFrom(admin, payroll, total)
```

```mermaid
sequenceDiagram
  participant R as Recipient UI
  participant W as Recipient Wallet
  participant P as PrivatePayroll
  participant T as Confidential Token
  participant SDK as Zama SDK / Relayer

  R->>W: claim(runId)
  W->>P: claim(runId)
  P->>P: mark claimed, increment claimedCount
  P->>T: confidentialTransfer(recipient, encryptedAmount)
  R->>P: getEncryptedPayment(runId, recipient)
  R->>SDK: generate transport key + sign permit
  R->>SDK: decryptValue(handle, permit)
  SDK-->>R: uint64 amount (authorized only)
```

## Contract architecture

### `PrivatePayroll.sol`

Inherits `ZamaBscConfig` for BNB/Zama FHEVM configuration.

#### State

- `address public immutable administrator`
- `address public immutable confidentialToken`
- `uint256 public nextRunId`
- `mapping(uint256 => PayrollRun) private _runs`
- `mapping(uint256 => address[]) private _recipients`
- `mapping(uint256 => mapping(address => Payment)) private _payments`
- `mapping(uint256 => euint64) private _runTotals`

#### Structs

`PayrollRun`:

- `PayrollStatus status` (`Draft`, `Approved`, `Funded`, `Completed`, `Cancelled`)
- `uint64 createdAt`
- `uint32 recipientCount`
- `uint32 claimedCount`

`Payment`:

- `address recipient`
- `euint64 encryptedAmount`
- `bool claimed`
- `bool exists`

#### Functions

| Function | Access | Behavior |
| --- | --- | --- |
| `createPayrollRun()` | administrator | Creates a new Draft run and emits `PayrollRunCreated`. |
| `addPayment(runId, recipient, encryptedAmount, inputProof)` | administrator, Draft only | Converts external encrypted input with `FHE.fromExternal`, grants ACL to contract/recipient/admin, updates encrypted run total, stores payment, rejects zero address and duplicates. |
| `approvePayrollRun(runId)` | administrator, Draft with recipients | Moves to Approved and locks payment changes. |
| `fundPayrollRun(runId, fundingReference)` | administrator, Approved only | Pulls only the still-missing part of the encrypted total via `confidentialTransferFrom(admin, contract, amount)`, stores the encrypted funded flag, emits `FundingSubmitted`. Status stays Approved; repeat calls never double-charge. |
| `openClaims(runId)` | administrator, Approved and funding submitted | Sets Funded, starts the claim window, emits `PayrollRunFunded`. The app calls it only when the funded flag decrypts to true. |
| `claim(runId)` | recipient, Funded only | Rejects unknown/already claimed payment; marks claimed and increments count before external call; grants transient access and calls `confidentialTransfer(recipient, amount, "")`; emits `PaymentClaimed`; completes run when all claimed. |
| `cancelPayrollRun(runId)` | administrator, Draft/Approved only | Moves to Cancelled and emits `PayrollRunCancelled`. |
| `getPayrollRun(runId)` | view | Returns public run metadata. |
| `getRecipients(runId)` | view | Returns recipient addresses. |
| `getEncryptedPayment(runId, recipient)` | view | Returns encrypted payment handle if it exists. |
| `getEncryptedTotal(runId)` | view | Returns encrypted run total handle. |
| `hasClaimed(runId, recipient)` | view | Returns claim state for an existing payment. |

#### Errors

`NotAdministrator`, `InvalidRecipient`, `InvalidRun`, `InvalidStatus`, `DuplicateRecipient`, `UnknownPayment`, `AlreadyClaimed`.

#### Events

All events are public metadata only:

- `PayrollRunCreated(runId, createdAt)`
- `PaymentAdded(runId, recipient)`
- `PayrollRunApproved(runId)`
- `PayrollRunFunded(runId, fundingReference)`
- `PaymentClaimed(runId, recipient)`
- `PayrollRunCompleted(runId)`
- `PayrollRunCancelled(runId)`

No event includes a plaintext amount.

### Lifecycle state machine

```mermaid
stateDiagram-v2
  [*] --> Draft: createPayrollRun
  Draft --> Approved: approvePayrollRun (recipients > 0)
  Draft --> Cancelled: cancelPayrollRun
  Approved --> Approved: fundPayrollRun (token transferFrom, may be retried)
  Approved --> Funded: openClaims (after funded flag is true)
  Approved --> Cancelled: cancelPayrollRun
  Funded --> Completed: all recipients claimed
  Funded --> Funded: partial claim
  Cancelled --> [*]
  Completed --> [*]
```

### Settlement adapter

`contracts/interfaces/IConfidentialToken.sol` defines the minimal ERC-7984 surface used by payroll:

- `confidentialTransferFrom(address from, address to, externalEuint64 encryptedAmount, bytes inputProof) returns (euint64)`
- `confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes inputProof) returns (euint64)`

Existing encrypted handles are passed with an empty input proof. Before each token call, `PrivatePayroll` grants transient ACL access to the confidential token for the relevant handle.

`contracts/mocks/MockConfidentialToken.sol` implements the adapter surface for local FHEVM tests:

- Encrypted balances mapping.
- Operator timestamps via `setOperator` / `isOperator`.
- Encrypted `mint` from external input.
- Encrypted `confidentialTransfer` and `confidentialTransferFrom` with FHE add/sub.
- Grants balance ACL access only to the account holder and contract.

The real BNB testnet confidential token interface must be verified before deployment. The adapter boundary is intentionally narrow so the payroll core does not depend on unrelated token features.

### ACL and privacy boundary

- Payment amount handles are allowed for:
  - `address(this)` via `FHE.allowThis`
  - recipient via `FHE.allow`
  - administrator via `FHE.allow`
- Run total handles are allowed for contract and administrator.
- Transient access to token handles is granted only for the settlement call.
- Recipient balances in the mock token are allowed only to the account holder and token contract.
- Visual masking in the frontend is not the security boundary; contract ACL permissions are.

## Event and activity indexing

The frontend does not run an indexer. `readOnChainActivity` calls `getContractEvents` on the configured contract from `VITE_PAYFLOW_DEPLOY_BLOCK` (or block `0` if unset) to latest, sorts by block/log index descending, caps at 25 entries, and resolves block timestamps for relative labels.

Event mapping:

| Event | Activity title | Icon |
| --- | --- | --- |
| `PayrollRunCreated` | Payroll run created | approved |
| `PaymentAdded` | Payment added | approved |
| `PayrollRunApproved` | Payroll run approved | approved |
| `PayrollRunFunded` | Payroll run funded | funded |
| `PaymentClaimed` | Payment claimed | claimed |
| `PayrollRunCompleted` | Payroll run completed | claimed |
| `PayrollRunCancelled` | Payroll run cancelled | approved |

Activity items link to the transaction on BscScan when a hash is available.

## Tooling and configuration

### Hardhat config

- Solidity `0.8.27` (default and production optimizer profile).
- Plugins: `@nomicfoundation/hardhat-toolbox-viem`, `@fhevm/hardhat-plugin-v3`.
- Networks:
  - `hardhatMainnet` — EDR simulated local L1.
  - `localhost` — HTTP `127.0.0.1:8545`, chain ID 31337.
  - `bnbTestnet` — HTTP chain ID 97, `BNB_TESTNET_RPC_URL`, `BNB_TESTNET_PRIVATE_KEY`.

### Build pipeline

- Frontend: `tsc -b && vite build`.
- Contracts: `hardhat build` / `hardhat test`.
- Contract TypeScript: `tsc --project tsconfig.hardhat.json --noEmit`.

## Roadmap workspace architecture

The `/workspace` route adds the roadmap product features on top of the payroll core:

- **Frontend:** `src/WorkspacePage.tsx` with wallet sign-in, organization selector, members, notifications, compliance reports, and treasury approvals.
- **API client:** `src/lib/backend.ts` using `VITE_API_URL` (default `/api`, proxied to `http://localhost:8787` in development).
- **Backend:** `server/src/index.ts` Express API with wallet nonce + EIP-191 signature verification, opaque session tokens, and role checks (`owner`, `admin`, `treasurer`, `viewer`).
- **Database:** PostgreSQL schema in `server/db/schema.sql`, applied with `npm run db:migrate`. Tables cover auth nonces/sessions, organizations/members, notification preferences/notifications, compliance reports, treasury policies, and treasury approvals.
- **Privacy boundary:** the API rejects metadata/summary objects containing sensitive key names (`amount`, `salary`, `compensation`, `wage`, `rate`, `plaintext`). Compliance reports are generated from public run/event metadata only. Confidential amounts remain onchain in `PrivatePayroll`.
- **Treasury enforcement:** the dashboard checks `/api/orgs/:orgId/treasury/approvals/check` before live fund/reclaim transactions when a workspace session and organization are selected; policy-required actions are blocked until approved in `/workspace`.
- **Notification delivery:** in-app notifications are always stored; optional webhook and Resend email delivery are configured via environment variables, with delivery status tracked per notification.
- **Compliance exports:** reports can be downloaded as CSV (public run/event metadata only) or JSON and deleted by authorized roles.
- **Hardening:** security headers, rate limiting, body-size limits, expired session/nonce cleanup, and `/api/health`.
- **Local Postgres:** `docker-compose.yml` provides a Postgres 16 service; configure `DATABASE_URL` for the API.

## Deployment architecture

1. Deploy or confirm an ERC-7984 confidential token on BNB testnet.
2. Deploy `PrivatePayroll(administrator, confidentialToken)` using the deploy script.
3. Set `VITE_PAYFLOW_PAYROLL_ADDRESS`, `VITE_BNB_TESTNET_RPC_URL`, and `VITE_PAYFLOW_DEPLOY_BLOCK` in `.env.local`.
4. Connect an injected wallet on chain ID 97.
5. On first funding, the frontend authorizes the payroll contract as token operator and then funds the run.

See [deployment.md](deployment.md) and [docs/phase-2-deployment.md](docs/phase-2-deployment.md).

## Current limitations

- Not yet deployed to BNB testnet in this workspace.
- Confidential token interface is verified against a local mock, not the pinned testnet token.
- No backend, database, or indexer.
- Wallet addresses, transaction timing, and public metadata remain visible.
- Testnet-only software; not audited for production use.
