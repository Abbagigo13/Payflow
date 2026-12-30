# PayFlow Private

Confidential payroll for onchain teams and DAOs. Pay people onchain without publishing their salaries.

Built with [Zama FHEVM](https://docs.zama.org/protocol) on BNB Smart Chain testnet. This is a testnet prototype. It has not been independently audited and must not be used with real funds or real payroll data.

## Problem

Public blockchains prove that a payment happened. They also publish who was paid, how much, and how often. For payroll that means every salary, contractor rate and payment cadence becomes permanently visible to anyone. Offchain payroll fixes the privacy problem but loses verifiable settlement and self-custodial claims.

## Solution

PayFlow Private separates the proof of payment from the exposure of the amount.

- Payment amounts are stored on-chain as Zama FHE encrypted values and moved with an ERC-7984 confidential token (cUSDCMock).
- The payroll contract controls who may decrypt each value, using Zama's ACL.
- Everything that is not an amount stays public and verifiable: run status, recipient addresses, claim state, timestamps and events.

## Live demo

[PLACEHOLDER: add the deployed app URL here]

Run it locally with the steps below, or follow [Test it in 5 minutes](#test-it-in-5-minutes).

## How it works

1. **Create and fill a run.** The administrator creates a run and adds recipients. Each amount is encrypted in the browser before it is sent.
2. **Approve.** Approval locks recipients and amounts.
3. **Fund in two steps.** The payroll contract pulls the encrypted total from the administrator and the run stays *Approved*. The administrator decrypts the encrypted funded flag. If it is false, top up and fund again (repeated calls never double-charge). If it is true, the administrator opens claims.
4. **Claim.** Opening claims sets the status to *Funded* and starts a 90-day claim window. Each recipient claims and can decrypt their own payment.
5. **Reclaim or cancel.** After the deadline the administrator can reclaim what was not claimed (status *Expired*). A *Draft* or *Approved* run can be cancelled and anything held is refunded.

Run statuses: Draft, Approved, Funded, Completed, Cancelled, Expired.

## What is private and what is public

| Data | Can decrypt |
| --- | --- |
| A recipient's payment amount | the payroll contract, that recipient, the administrator |
| Run total, funded flag, unclaimed amount | the payroll contract, the administrator |
| Token balances | the holder (and the token contract) |
| Public on-chain: recipient addresses, run status and counts, claimed true/false, timestamps, event logs, and the encrypted handles themselves (a handle is a reference and reveals nothing) | everyone |

Transfers between addresses are visible on-chain; only the amounts are hidden. In a run with a single recipient the run total is the same encrypted value as that recipient's payment, so that recipient can decrypt it as well. Payment amounts are encrypted on-chain. Only the payroll contract, the recipient and the administrator are authorized to decrypt a payment.

Runs can be exported as CSV from the run modal and from `/verify`. The default file has public data only (no amounts). The administrator can optionally export with amounts, which are decrypted in the browser and never uploaded.

You can check this yourself on the public verification page at `/verify`. It reads a run from the chain, lists its events and encrypted handles, and asks Zama's ACL contract whether any address may decrypt a handle.

## Architecture

- **Frontend:** Vite, React, TypeScript, viem, `@fhevm/sdk`. Routes are plain path checks in `src/App.tsx`: `/` landing, `/app` dashboard, `/docs`, `/verify`, `/privacy`, `/terms` and the optional `/workspace`.
- **Contracts:** `contracts/PrivatePayroll.sol` and a mock confidential token for tests (Hardhat 3).
- **Optional Workspace backend:** Express and Postgres in `server/` for organisations, notifications, reports and treasury approvals. Its roles and approvals are off-chain and not enforced by the contract. In production the Workspace link is hidden unless `VITE_API_URL` is set.

Current BNB testnet deployment (chain ID 97):

| Item | Value |
| --- | --- |
| Payroll contract | `0xa74f431270ca7472192b92d0581bb36a95af717c` |
| Administrator | `0x2a9dda16f68c4e67a4a889b662be682c2e784454` |
| Confidential token (cUSDCMock) | `0xbD875FBC6048461f703691793049Da082CeF9e78` |
| Deployment block | `151290272` |

More detail: [architecture.md](architecture.md), [security.md](security.md), [integration.md](integration.md), [deployment.md](deployment.md).

## Run locally

Prerequisites: Node.js 22 or newer and npm.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open `http://localhost:5173/`. With `VITE_PAYFLOW_PAYROLL_ADDRESS` empty the dashboard runs in demo mode with in-memory data. The `.env.example` file documents every variable.

### Environment variables

| Variable | Scope | Purpose |
| --- | --- | --- |
| `VITE_PAYFLOW_PAYROLL_ADDRESS` | Frontend | Deployed `PrivatePayroll` address. Empty enables demo mode. |
| `VITE_PAYFLOW_DEPLOY_BLOCK` | Frontend | Deployment block. Event scans start here. |
| `VITE_BNB_TESTNET_RPC_URL` (`_2`, `_3`) | Frontend | BNB testnet read RPC and optional fallbacks. |
| `VITE_SEPOLIA_RPC_URL` | Frontend | Optional Ethereum Sepolia RPC. The Zama SDK verifies the FHE public key against a contract on Sepolia. |
| `VITE_API_URL` | Frontend | Optional Workspace backend. Unset hides the Workspace link in production. |
| `VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` | Frontend | cUSDCMock address. |
| `VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS` | Frontend | USDCMock address used by "Get test tokens". |
| `BNB_TESTNET_RPC_URL`, `BNB_TESTNET_PRIVATE_KEY` | Deploy only | Hardhat network settings, from its keystore or the environment. Never put the key in a `VITE_` variable. |
| `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` | Deploy only | Token passed to the payroll constructor. |
| `DATABASE_URL`, `PORT`, `CORS_ORIGIN`, `TRUST_PROXY`, `VITE_API_PROXY_TARGET`, notification settings | Optional backend | See `.env.example`. |

`VITE_*` values are visible in the browser.

## Test it in 5 minutes

You need two wallets on BNB testnet: the administrator wallet and a recipient wallet. Get testnet BNB for gas from the BNB testnet faucet: [PLACEHOLDER: add faucet link].

1. Open `/app` and connect the administrator wallet.
2. Click **Get test tokens** to mint and wrap cUSDCMock.
3. Create a run, add a payment for the recipient address, then approve the run.
4. Fund the run and confirm each wallet prompt. The app opens claims once the funded flag is true.
5. Connect the recipient wallet, claim the payment and reveal your amount.
6. Open `/verify?run=0` to see the public view of the same run.

## Tests

```bash
npm run check             # TypeScript
npm test                  # unit tests (Vitest)
npm run build             # production build
npm run server:typecheck  # backend types
npm run contracts:typecheck
npm run contracts:test    # contract tests against a local FHEVM
npm run test:e2e          # Playwright (install once: npx playwright install chromium)
```

## Known limitations and trust assumptions

- A single administrator wallet controls a run.
- The contract cannot check that funding succeeded, because the result is encrypted. The administrator must decrypt the funded flag before opening claims. The app enforces this; the contract trusts the administrator.
- The token approval for the payroll contract lasts 1 hour and is revoked after funding.
- The claim window is a 90-day constant.
- Workspace roles and treasury approvals live in an off-chain database and are not enforced on-chain.
- Wallet addresses, timing and transaction activity are public. Only amounts are protected.
- No independent audit. This is a BNB testnet prototype.

## Roadmap

- Test the full flow end to end on BNB testnet with funded wallets and record the evidence.
- Enforce Workspace roles and treasury approvals on-chain.
- Independent security audit before any mainnet use.
- Optional email and push notifications on top of the Workspace API.

## License

MIT. See [LICENSE](LICENSE). Not affiliated with or endorsed by Zama or BNB Chain.
