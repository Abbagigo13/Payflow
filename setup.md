# Local Setup

## Prerequisites

- Node.js and npm (use the versions compatible with Hardhat 3 and Vite in `package-lock.json`).
- Git.
- A modern browser with an injected wallet (for example MetaMask) for live testnet mode.
- No wallet is required to preview the landing page or dashboard demo mode.

## Install dependencies

From the project root:

```bash
npm ci
```

Use `npm ci` to install exactly from `package-lock.json`.

## Environment configuration

Copy the example file:

```bash
cp .env.example .env.local
```

PowerShell:

```powershell
Copy-Item .env.example .env.local
```

### Demo mode

Leave `VITE_PAYFLOW_PAYROLL_ADDRESS` empty.

The frontend will:

- Show the landing page.
- Let you connect in demo mode when no injected wallet exists.
- Use local mock runs, payments, and activities in the dashboard.

### Live BNB testnet mode

Set in `.env.local`:

```bash
VITE_PAYFLOW_PAYROLL_ADDRESS=0xYourDeployedPayrollAddress
VITE_BNB_TESTNET_RPC_URL=https://your-bnb-testnet-rpc.example
VITE_PAYFLOW_DEPLOY_BLOCK=12345678
VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS=0x...
VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS=0x...
```

- `VITE_PAYFLOW_PAYROLL_ADDRESS` enables live contract reads/writes.
- `VITE_BNB_TESTNET_RPC_URL` is used for reads and event queries; a public BNB testnet RPC fallback is used if unset.
- `VITE_PAYFLOW_DEPLOY_BLOCK` is optional but recommended for the activity feed event scan.

`VITE_*` variables are visible in the browser. Never put private keys in them.

## Workspace backend (Postgres)

The `/workspace` route requires the Express + Postgres workspace API.

Start Postgres locally with Docker:

```bash
docker compose up -d postgres
```

Set backend variables (in `.env` or your shell):

```bash
DATABASE_URL=postgresql://payflow:payflow@localhost:5432/payflow
PORT=8787
CORS_ORIGIN=http://localhost:5173
```

Optional notification delivery providers:

```bash
NOTIFICATION_WEBHOOK_URL=
NOTIFICATION_WEBHOOK_SECRET=
RESEND_API_KEY=
NOTIFICATION_FROM_EMAIL=PayFlow Private <notifications@your-domain.example>
```

Members can have an optional email in the workspace; when `RESEND_API_KEY` is set, notifications are also emailed. When `NOTIFICATION_WEBHOOK_URL` is set, every notification is posted to that webhook. Delivery status is recorded on each notification (`in_app`, `delivered`, or `failed`).

Run the migration and start the API in a second terminal:

```bash
npm run db:migrate
npm run server:dev
```

The frontend calls `/api`; Vite proxies it to `http://localhost:8787` in development. Set `VITE_API_URL=/api` (default) or a full URL in `.env.local` for a deployed API.

## Run the frontend

```bash
npm run dev
```

Routes:

- `http://localhost:5173/` — landing page.
- `http://localhost:5173/app` — dashboard.

The dev server binds to `0.0.0.0` for LAN/device testing.

## Run contract tests

```bash
npm run contracts:test
```

This compiles Solidity contracts, starts the local Hardhat EDR network with the FHEVM plugin, deploys `MockConfidentialToken` and `PrivatePayroll`, and runs the security test suite.

Expected result: all tests passing (currently 11).

## Verification commands

```bash
npm run check                # TypeScript frontend check
npm run test                 # Vitest frontend unit tests
npm run build                # TypeScript build + Vite production build
npm run contracts:typecheck  # Hardhat config/test/script TypeScript check
npm run contracts:build      # Compile Solidity contracts
npm run contracts:test       # Run FHEVM contract tests
npm run test:e2e             # Playwright browser smoke tests
npm run server:typecheck     # Workspace API TypeScript check
npm run server:dev           # Start workspace API (needs Postgres)
npm run db:migrate           # Apply Postgres schema
```

Install the Playwright Chromium browser once before running e2e tests:

```bash
npx playwright install chromium
```

## Project layout

```text
src/
  main.tsx                   React entry
  App.tsx                    Dashboard shell, admin/recipient views
  LandingPage.tsx            Marketing landing page
  styles.css                 Global tokens, lp-* landing, dashboard styles
  lib/
    chain.ts                 BNB testnet config + explorer helpers
    wallet.ts                Wallet connection, chain switching, events
    privatePayroll.ts        ABIs, reads/writes, FHE encrypt/decrypt, activity
contracts/
  PrivatePayroll.sol         Payroll lifecycle + encrypted settlement
  interfaces/IConfidentialToken.sol
  mocks/MockConfidentialToken.sol
scripts/
  deploy-private-payroll.ts  BNB testnet deploy script
test/
  PrivatePayroll.ts          Contract/FHEVM tests
hardhat.config.ts            Hardhat 3 + FHEVM plugin config
```

## Using the dashboard

### Connect wallet

- Click **Connect wallet** in the dashboard.
- If an injected wallet exists, the app requests accounts and checks chain ID 97.
- If the wallet is on another network, the app requests switching to BNB testnet (and adds the chain if missing).
- If no injected wallet exists, the app enters demo mode.

### Role toggle

Use **View as recipient / View as admin** in the top bar (or mobile bottom navigation) to switch between:

- Administrator workspace: runs, metrics, activity, create/add/approve/fund/cancel actions.
- Recipient view: wallet-scoped payments, claim, reveal.

### Live mode requirements

- Wallet on BNB testnet (chain ID 97).
- `VITE_PAYFLOW_PAYROLL_ADDRESS` configured.
- Administrator wallet matches the contract administrator for admin actions.
- Recipient wallet must be included in a run to see a payment.

## Windows notes

Windows PowerShell does not support `export VAR=value`. Use:

```powershell
$env:BNB_TESTNET_RPC_URL = "https://your-rpc.example"
$env:BNB_TESTNET_PRIVATE_KEY = "0x..."
$env:PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS = "0x..."
```

## Common issues

### Vite dev server shows stale dependency optimization

After changing dependencies or lockfile, restart the dev server:

```bash
# stop the running dev process, then
npm run dev
```

If using background process on Windows, find and stop the process listening on port 5173.

### `node:url` externalized warning during build

The `@fhevm/sdk` WASM loader emits a browser externalization warning for a Node-only code path. The app uses `wasmAssetLoadMode: 'embedded-base64'`, and the production build succeeds. The warning is expected from the SDK.

### Large bundle warning

The production build includes the Zama FHEVM WASM base64 assets, so the bundle exceeds Vite's default chunk warning threshold. This is expected for the current single-page integration.

### Encrypted input verification fails

Encrypted inputs are bound to the contract address and sender. Create the encrypted input for the same contract address and wallet that will submit the transaction.

### FHEVM test fails with unexpected return data

Ensure any contract performing FHE operations inherits `ZamaBscConfig`. Both `PrivatePayroll` and `MockConfidentialToken` do.

### Hardhat deploy script says token address is required

Set `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` in the deploy shell before running `npm run contracts:deploy:testnet`.

### `git` shows `vite.log`

`vite.log` is generated by the dev server and is ignored. Do not commit it.

## Next steps

- Read [architecture.md](architecture.md) for system design.
- Read [integration.md](integration.md) for contract/FHE flows.
- Read [deployment.md](deployment.md) before deploying to BNB testnet.
- Read [testing.md](testing.md) before changing security-sensitive code.
