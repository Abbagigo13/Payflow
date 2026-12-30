# Deployment Guide

## Status

Deployed on BNB Smart Chain testnet (chain ID 97):

| Item | Value |
| --- | --- |
| Payroll contract | `0xa74f431270ca7472192b92d0581bb36a95af717c` |
| Administrator | `0x2a9dda16f68c4e67a4a889b662be682c2e784454` |
| Confidential token | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| Deployment block | `151290272` |
| Deployment record | Redeployed December 2026 with the two-step funding flow (`fundPayrollRun`, then `openClaims`). Earlier deployments are retired. |
| Payroll explorer | https://testnet.bscscan.com/address/0xa74f431270ca7472192b92d0581bb36a95af717c |

Set `VITE_PAYFLOW_PAYROLL_ADDRESS=0xa74f431270ca7472192b92d0581bb36a95af717c` and `VITE_PAYFLOW_DEPLOY_BLOCK=151290272` in `.env.local`. This runbook also covers redeployment and verification.

For the shorter Phase 2 runbook, see [docs/phase-2-deployment.md](docs/phase-2-deployment.md).

## Target environment

| Setting | Value |
| --- | --- |
| Network | BNB Smart Chain testnet |
| Chain ID | `97` |
| Explorer | https://testnet.bscscan.com |
| Contract | `PrivatePayroll` |
| Constructor | `(address administrator, address confidentialToken)` |
| Hardhat network | `bnbTestnet` |
| Frontend route | `/app` |

## Prerequisites

- Node.js compatible with Hardhat 3 and Vite (use the project lockfile).
- BNB testnet RPC URL.
- Dedicated testnet deployer wallet with a small amount of tBNB.
- A deployed ERC-7984 confidential token on BNB testnet whose interface matches `contracts/interfaces/IConfidentialToken.sol`.
- The deployer wallet must be the intended payroll administrator.

## Environment variables

### Deploy shell

Set these in the shell or CI secret store only:

```bash
BNB_TESTNET_RPC_URL="https://your-bnb-testnet-rpc.example"
BNB_TESTNET_PRIVATE_KEY="0x..."
PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS="0x..."
```

PowerShell:

```powershell
$env:BNB_TESTNET_RPC_URL = "https://your-bnb-testnet-rpc.example"
$env:BNB_TESTNET_PRIVATE_KEY = "0x..."
$env:PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS = "0x..."
```

Never put `BNB_TESTNET_PRIVATE_KEY` in a frontend env file.

### Frontend (`.env.local`)

```bash
VITE_PAYFLOW_PAYROLL_ADDRESS=0x...
VITE_BNB_TESTNET_RPC_URL=https://your-bnb-testnet-rpc.example
VITE_PAYFLOW_DEPLOY_BLOCK=0
VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS=0x...
VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS=0x...
```

`VITE_*` values are browser-visible.

## Pre-deployment verification

Run all checks from the project root:

```bash
npm ci
npm run check
npm run build
npm run contracts:typecheck
npm run contracts:build
npm run contracts:test
```

Confirm `11 passing` (or the current suite count) for contract tests.

## Deployment steps

### 1. Verify the confidential token

Before deploying payroll:

1. Confirm the token address on BscScan.
2. Verify it supports the expected ERC-7984 functions:
   - `confidentialTransferFrom(address from, address to, externalEuint64 encryptedAmount, bytes inputProof)`
   - `confidentialTransfer(address to, externalEuint64 encryptedAmount, bytes inputProof)`
   - `isOperator(address holder, address spender)`
   - `setOperator(address operator, uint48 until)`
3. Confirm how existing encrypted handles are passed (empty input proof).
4. Update `IConfidentialToken.sol` and tests if the real token interface differs from the local mock.

### 2. Deploy `PrivatePayroll`

```bash
npm run contracts:deploy:testnet
```

The script (`scripts/deploy-private-payroll.ts`) connects to `bnbTestnet`, reads the deployer wallet, requires `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS`, and deploys:

```solidity
new PrivatePayroll(administrator, confidentialToken)
```

It prints JSON:

```json
{
  "network": "bnbTestnet",
  "chainId": 97,
  "administrator": "0x...",
  "confidentialToken": "0x...",
  "payroll": "0x..."
}
```

Copy the `payroll` address.

### 3. Verify on BscScan

- Confirm the deployed contract address.
- Confirm the constructor arguments: administrator and confidential token.
- Confirm `administrator()` returns the intended deployer.
- Confirm `confidentialToken()` returns the intended token.
- Confirm the contract source is verified if desired.

### 4. Configure the frontend

```bash
cp .env.example .env.local
```

Set:

- `VITE_PAYFLOW_PAYROLL_ADDRESS` to the deployed payroll address.
- `VITE_BNB_TESTNET_RPC_URL` to a reliable BNB testnet RPC.
- `VITE_PAYFLOW_DEPLOY_BLOCK` to the deployment block number.
- Token addresses if needed for display/config.

### 5. Start and smoke test

```bash
npm run dev
```

Open `http://localhost:5173/app`.

Smoke test checklist:

1. Connect the administrator wallet on BNB testnet (chain ID 97).
2. Confirm admin dashboard loads runs from the contract.
3. Create a payroll run.
4. Add a recipient address and amount.
5. Approve the run.
6. Fund the run:
   - First funding may prompt a `setOperator` transaction on the confidential token.
   - Then prompt `fundPayrollRun`.
7. Verify activity feed shows public events with no amounts.
8. Connect/switch to recipient wallet and view recipient dashboard.
9. Claim the payment.
10. Reveal the amount with signed decryption permit.
11. Verify a second claim fails.
12. Verify another wallet cannot decrypt the payment.

## Funding and operator authorization

`fundPayrollRun` calls `confidentialTransferFrom(administrator, payroll, total)` (the overload that takes an existing encrypted handle, no input proof). The run stays `Approved` until the administrator calls `openClaims`, which the app does automatically once the encrypted funded flag decrypts to true.

For that to succeed:

- The administrator must hold enough confidential token balance for the run total.
- The administrator must have set `PrivatePayroll` as an operator on the confidential token.

The frontend handles this automatically:

1. Reads `isOperator(administrator, payroll)`.
2. If false, submits `setOperator(payroll, chainTime + 1 hour)`.
3. Submits `fundPayrollRun`, revokes the token approval (`setOperator(payroll, 0)`), decrypts the funded flag, and submits `openClaims` only if it is true. If the balance was too low nothing is lost: the run stays Approved, so top up and fund again.

If you are funding manually with another tool, submit `setOperator` first.

## Rollback and recovery

The contract is immutable and has no upgrade proxy. If a deployment issue is found:

1. Stop using the frontend configuration pointing at the bad address.
2. Deploy a new `PrivatePayroll` contract with the corrected configuration.
3. Update `VITE_PAYFLOW_PAYROLL_ADDRESS` and `VITE_PAYFLOW_DEPLOY_BLOCK`.
4. Recreate runs on the new contract.

There is no automatic migration of encrypted payment records between contract deployments.

## Troubleshooting

### `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS is required`

Set the environment variable in the same shell before running the deploy script.

### `BNB_TESTNET_PRIVATE_KEY did not provide an administrator wallet`

Set a valid `BNB_TESTNET_PRIVATE_KEY` and `BNB_TESTNET_RPC_URL` in the deploy shell.

### Funding reverts

Check:

- Administrator token balance covers the encrypted run total.
- Payroll contract is authorized as token operator.
- Run status is Approved.
- Real token interface matches the adapter assumptions.

### Claim reverts

Check:

- Run status is Funded.
- Caller is an existing recipient payment.
- Payment is not already claimed.
- Payroll contract holds enough confidential token balance.

### Activity feed fails or is slow

Set `VITE_PAYFLOW_DEPLOY_BLOCK` to the deployment block to avoid scanning from genesis.

### Reveal fails

Check:

- Wallet is on BNB testnet.
- Connected wallet is authorized in contract ACL (recipient or administrator).
- `@fhevm/sdk` WASM assets loaded correctly.
- Zama relayer is reachable.

## Workspace backend deployment

The `/workspace` API requires PostgreSQL. For production:

- Provision a managed Postgres instance and set `DATABASE_URL` as a secret.
- Run `npm run db:migrate` against the production database.
- Set `CORS_ORIGIN` to the exact frontend origin(s), comma-separated.
- Set `TRUST_PROXY=true` when running behind a reverse proxy/load balancer.
- Terminate HTTPS at the proxy and set `NODE_ENV=production` for HSTS/security headers.
- Set `VITE_API_URL` in the frontend build to the public API URL.
- Configure notification delivery if needed:
  - `NOTIFICATION_WEBHOOK_URL` and optional `NOTIFICATION_WEBHOOK_SECRET`
  - `RESEND_API_KEY` and `NOTIFICATION_FROM_EMAIL`
- Monitor `GET /api/health` and alert on non-200 responses.
- Back up Postgres and define a report retention/deletion policy.

The API includes request rate limiting, security headers, expired session/nonce cleanup, wallet signature auth, and sensitive-key rejection for compliance/approval metadata.

## Mainnet considerations (future)

Before any mainnet deployment:

- Replace the mock token with a production-audited ERC-7984 token.
- Replace `MockConfidentialToken` assumptions with full token semantics.
- Conduct an independent security audit.
- Add monitoring/indexing.
- Add multisig or governance control for the administrator role if required.
- Complete compliance, tax, and operational reviews.
- Verify gas and relayer behavior under production load.
