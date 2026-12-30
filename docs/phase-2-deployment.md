# Phase 2 deployment runbook

PayFlow Private Phase 2 deploys the encrypted payroll core to BNB Smart Chain testnet.

Current testnet deployment:

| Item | Value |
| --- | --- |
| Payroll contract | `0xa74f431270ca7472192b92d0581bb36a95af717c` |
| Administrator | `0x2a9dda16f68c4e67a4a889b662be682c2e784454` |
| Confidential token | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| Deployment block | `151290272` | The contract stores payroll amounts as Zama FHE `euint64` handles, authorizes the payroll contract, the recipient and the administrator to decrypt each amount, and records the payroll lifecycle and claim state.

Settlement uses the ERC-7984 confidential token cUSDCMock. Funding is two steps: `fundPayrollRun` pulls the encrypted run total and leaves the run Approved, then the administrator verifies the encrypted funded flag and calls `openClaims`, which starts the 90-day claim window.

## BNB testnet configuration

| Setting | Value |
| --- | --- |
| Network | BNB Smart Chain testnet |
| Chain ID | `97` |
| Explorer | https://testnet.bscscan.com |
| RPC variable | `BNB_TESTNET_RPC_URL` |
| Signer variable | `BNB_TESTNET_PRIVATE_KEY` |
| Frontend contract variable | `VITE_PAYFLOW_PAYROLL_ADDRESS` |
| Frontend RPC variable | `VITE_BNB_TESTNET_RPC_URL` |
| Confidential token variable | `VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` |
| Public token variable | `VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS` |

The frontend token defaults are the hackathon mock token addresses recorded in `.env.example`. Set an explicit value when deploying against a different testnet token contract.

## Deploy the contract

Use Node.js dependencies from the lockfile, then provide the RPC URL and deployer key to the Hardhat process:

```bash
npm ci
export BNB_TESTNET_RPC_URL="https://your-bnb-testnet-rpc.example"
export BNB_TESTNET_PRIVATE_KEY="0x..."
export PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS="0x..."
npm run contracts:build
npm run contracts:deploy:testnet
```

The deployment command prints JSON containing the network, chain ID, administrator address, confidential token address, and deployed `PrivatePayroll` address. Copy the payroll address into a local browser environment file:

```bash
cp .env.example .env.local
# Set VITE_PAYFLOW_PAYROLL_ADDRESS to the deployed address.
npm run dev
```

`VITE_*` values are browser-visible. They may contain contract addresses and public token addresses only.

## Frontend live mode

When an injected wallet is connected on BNB Smart Chain testnet and `VITE_PAYFLOW_PAYROLL_ADDRESS` is set, the dashboard switches from demo data to the on-chain payroll contract:

- The administrator view loads runs from `nextRunId`, `getPayrollRun`, and `getRecipients`, creates runs, adds encrypted payments, approves or cancels runs, and submits `fundPayrollRun` transactions for approved runs.
- Funding checks the confidential token operator allowance and submits `setOperator` for the payroll contract before the first `fundPayrollRun` transaction.
- The recipient view loads runs where the connected wallet is a recipient and submits `claim` transactions for funded payments.
- The recent activity feed is derived from contract events and exposes only public metadata.
- Revealing a payment amount reads the encrypted handle from `getEncryptedPayment` and requests an authorized Zama user decryption through `@fhevm/sdk` using the connected wallet signature.
- Without an injected wallet, or without a configured payroll address, the app falls back to local demo interactions.

The frontend uses `VITE_BNB_TESTNET_RPC_URL` for read calls and falls back to a public BNB testnet RPC endpoint when it is unset. Set `VITE_PAYFLOW_DEPLOY_BLOCK` to the payroll deployment block so the activity feed scans a bounded event range.

## Key handling

- Never commit `.env`, `.env.local`, private keys, seed phrases, or RPC credentials.
- Use a dedicated testnet administrator wallet with only the funds needed for deployment and testing.
- Keep `BNB_TESTNET_PRIVATE_KEY` in a local shell secret store or CI secret manager. Do not put it in a frontend environment file.
- Confirm the deployer address before sending the deployment transaction.
- Verify the deployed address and administrator on BscScan before configuring the frontend.
- Do not use a production wallet for this testnet milestone.

## Validation commands

Run the frontend and contract checks before a deployment or commit:

```bash
npm run check
npm run build
npm run contracts:typecheck
npm run contracts:build
npm run contracts:test
```

The local FHEVM tests cover encrypted amount storage and authorized decryption, outsider and cross-recipient decryption rejection, lifecycle locking, cancelled-run claim rejection, recipient-only claims, duplicate-claim rejection, administrator-only lifecycle transitions, event payload privacy, operator authorization, and encrypted token settlement.

## Contract boundary

The encrypted payment amount is accepted through an external FHE input and converted with `FHE.fromExternal`. The contract grants itself, the recipient, and the administrator permission to use the encrypted handle. Public events expose run IDs, recipients, statuses, counts, and funding references without exposing plaintext payment amounts.

Settlement uses the ERC-7984 confidential token flow. Each run keeps an encrypted total computed with FHE addition. `fundPayrollRun` pulls that encrypted total from the administrator into the contract via `confidentialTransferFrom`, requiring the administrator to authorize the payroll contract as a token operator first. `claim` transfers the recipient's encrypted payment from the contract to the recipient via `confidentialTransfer`. A local `MockConfidentialToken` exercises the adapter in FHEVM tests; verify the pinned BNB testnet token interface before deploying.
