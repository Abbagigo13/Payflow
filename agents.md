# Agent Guide

This file is the working guide for AI coding agents and human contributors operating in this repository.

## Project summary

PayFlow Private is a confidential payroll app for onchain teams:

- React + Vite + TypeScript frontend (`src/`).
- Hardhat 3 + Solidity + Zama FHEVM contract layer (`contracts/`).
- BNB Smart Chain testnet target (chain ID 97).
- Confidential settlement through an ERC-7984 token adapter boundary.

## Fast commands

```bash
npm ci
npm run dev
npm run check
npm run build
npm run contracts:typecheck
npm run contracts:build
npm run contracts:test
npm run contracts:deploy:testnet
npm run db:migrate
npm run server:dev
npm run server:typecheck
```

Windows PowerShell does not support `export VAR=value`; use:

```powershell
$env:VAR = "value"
```

## Source map

| Area | Files |
| --- | --- |
| Landing page | `src/LandingPage.tsx`, `lp-*` rules in `src/styles.css` |
| Dashboard | `src/App.tsx`, dashboard rules in `src/styles.css` |
| Chain config | `src/lib/chain.ts` |
| Wallet | `src/lib/wallet.ts` |
| Contract/FHE client | `src/lib/privatePayroll.ts` |
| Payroll contract | `contracts/PrivatePayroll.sol` |
| Token interface | `contracts/interfaces/IConfidentialToken.sol` |
| Mock token | `contracts/mocks/MockConfidentialToken.sol` |
| Tests | `test/PrivatePayroll.ts` |
| Deploy script | `scripts/deploy-private-payroll.ts` |
| Hardhat config | `hardhat.config.ts` |
| Environment example | `.env.example` |
| Deployment docs | `deployment.md`, `docs/phase-2-deployment.md` |
| Workspace backend | `server/src/*`, `server/db/schema.sql`, `docker-compose.yml` |
| Workspace frontend | `src/WorkspacePage.tsx`, `src/lib/backend.ts` |

## Non-negotiable invariants

1. **Never expose plaintext payment amounts in events or public views.**
   - Events may include run IDs, recipients, counts, statuses, funding references, and encrypted handles only.
   - Frontend activity lists must remain public-metadata only.

2. **Contract ACL permissions are the security boundary.**
   - Visual masking is not privacy.
   - Payment handles are allowed to contract, recipient, and administrator.
   - Other wallets must fail to decrypt.

3. **Lifecycle guards must remain enforced.**
   - `addPayment` only in Draft.
   - `approvePayrollRun` only Draft with at least one recipient.
   - `fundPayrollRun` only Approved.
   - `claim` only Funded.
   - `cancelPayrollRun` only Draft or Approved.
   - Completed when all recipients claim.

4. **Claims must remain idempotent.**
   - Duplicate claims must revert.
   - Mark claimed state before external token transfer.

5. **No plaintext secrets in the frontend.**
   - `VITE_*` values are browser-visible.
   - Never put `BNB_TESTNET_PRIVATE_KEY` or RPC credentials in frontend env files.

6. **Live mode must not silently fake transactions.**
   - If a real wallet is connected but on the wrong chain or contract address is missing, block live actions with clear feedback.
   - Demo mode is only for local/no-wallet/no-contract fallback.

## Coding conventions

- TypeScript strict mode is enabled. Keep `npm run check` clean.
- Use existing viem and `@fhevm/sdk` APIs; do not introduce duplicate wallet/FHE libraries.
- Keep contract ABI and client helpers centralized in `src/lib/privatePayroll.ts`.
- Keep landing-page styles scoped with `lp-*` classes.
- Dashboard colors must stay aligned with the landing palette:
  - Dark `#0b0807`, accent `#ff5a2f`, accent deep `#d92d1a`, cream `#f7f4f0`, surface `#fffdfb`, blush `#fbeee7`, ink `#17110f`, muted `#6f625c`, line `#e9ded7`.
- Do not add comments unless they are necessary to explain non-obvious invariants. Match surrounding style.
- Prefer small, focused functions and existing UI components in `src/App.tsx`.
- Do not remove or rename public contract functions/events without updating:
  - `src/lib/privatePayroll.ts` ABI
  - `test/PrivatePayroll.ts`
  - `integration.md`, `architecture.md`, `deployment.md`
- Do not edit generated folders: `artifacts/`, `cache/`, `dist/`, `node_modules/`.
- `vite.log` is ignored and must not be committed.

## Security-sensitive changes

Before changing any of these, update tests and documentation:

- `PrivatePayroll.addPayment`
- `PrivatePayroll.fundPayrollRun`
- `PrivatePayroll.claim`
- `PrivatePayroll.cancelPayrollRun`
- ACL `FHE.allow*` / `FHE.allowTransient` calls
- Token settlement calls
- Wallet operator authorization (`isOperator` / `setOperator`)
- Decryption permit flow (`revealPaymentOnChain`)

Required tests for contract changes:

- Authorized administrator can perform lifecycle actions.
- Non-administrator is rejected.
- Recipient can claim only their own payment.
- Duplicate claim reverts.
- Cancelled run cannot be claimed.
- Approved run cannot be modified.
- Cross-recipient decryption fails.
- No plaintext amount in event ABI/log data.
- Funding and claim move encrypted token value exactly once.
- Funding without operator authorization fails.

## Frontend workflow

1. Read `src/App.tsx` and `src/lib/privatePayroll.ts` before changing dashboard behavior.
2. Keep demo fallback working.
3. For new onchain actions:
   - Add ABI entry if needed.
   - Add client helper with receipt check.
   - Wire busy/error/success states.
   - Refresh onchain data with `setRefreshKey`.
   - Add explorer link for transactions.
4. For new landing sections:
   - Edit `src/LandingPage.tsx`.
   - Use `lp-*` classes and add scoped styles in `src/styles.css`.
   - Preserve responsive breakpoints and reduced-motion behavior.
5. For dashboard color/style changes:
   - Prefer root CSS tokens in `src/styles.css`.
   - Replace hardcoded lavender/indigo/blue-purple values with warm palette equivalents.

## Verification before finishing

Run:

```bash
npm run check
npm run test
npm run build
npm run contracts:typecheck
npm run contracts:test
npm run test:e2e
```

If contracts changed, also run:

```bash
npm run contracts:build
```

If UI changed, verify both routes manually when possible:

- `http://localhost:5173/`
- `http://localhost:5173/app`

## Environment rules

Frontend (`.env.local`, never commit):

- `VITE_PAYFLOW_PAYROLL_ADDRESS`
- `VITE_BNB_TESTNET_RPC_URL`
- `VITE_PAYFLOW_DEPLOY_BLOCK`
- `VITE_PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS`
- `VITE_PAYFLOW_PUBLIC_TOKEN_ADDRESS`

Deploy shell only:

- `BNB_TESTNET_RPC_URL`
- `BNB_TESTNET_PRIVATE_KEY`
- `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS`

## Git hygiene

- Inspect `git status` and `git diff` before committing.
- Do not commit `.env`, `.env.local`, `vite.log`, `node_modules/`, `dist/`, `artifacts/`, or `cache/`.
- Only commit when explicitly asked.
- Write concise commit messages describing the milestone.

## Known boundaries

- Deployment to BNB testnet has not been performed in this workspace.
- The confidential token interface is verified against `MockConfidentialToken`, not the live BNB testnet token.
- Organization accounts, notifications, compliance, and advanced treasury features are intentionally deferred.
