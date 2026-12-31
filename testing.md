# Testing Guide

## Test strategy

PayFlow Private has three verification layers:

1. **Contract/FHEVM tests** — security-critical behavior of `PrivatePayroll`, ACL permissions, lifecycle guards, duplicate claims, event privacy, and confidential token settlement.
2. **Frontend unit tests** — chain/wallet helpers and onchain-to-display mapping/formatting.
3. **Browser smoke/e2e tests** — landing navigation, docs sidebar navigation, and dashboard demo-mode wallet modal/create/reveal flow on desktop and mobile viewports.

Manual QA is still required for live wallet/testnet flows.

## Commands

```bash
npm run check
npm run test
npm run build
npm run contracts:typecheck
npm run contracts:build
npm run contracts:test
npm run test:e2e
```

Install the Playwright Chromium browser once before e2e tests:

```bash
npx playwright install chromium
```

Individual commands:

| Command | What it does |
| --- | --- |
| `npm run check` | `tsc --noEmit` on `src/` |
| `npm run test` | Vitest unit tests (`src/lib/*.test.ts`) |
| `npm run test:e2e` | Playwright smoke tests (`e2e/smoke.spec.ts`) |
| `npm run build` | `tsc -b && vite build` |
| `npm run contracts:typecheck` | TypeScript check for Hardhat config, tests, scripts |
| `npm run contracts:build` | `hardhat build` |
| `npm run contracts:test` | `hardhat test` with FHEVM plugin |

## Contract test suite

`test/PrivatePayroll.ts` runs against the local Hardhat EDR network with the FHEVM plugin and `MockConfidentialToken`.

Current tests (28 passing). The first 21 cover the lifecycle, funding and token settlement; the last 7 cover access control and reverts:

1. **starts with no payroll runs**
   - Deploys the contract and checks `nextRunId == 0`.

2. **stores encrypted payment values and grants access to the recipient and administrator**
   - Creates a run, adds an encrypted payment.
   - Verifies the handle is non-zero.
   - Recipient and administrator can decrypt to `2400`.
   - Outsider cannot decrypt.
   - Another recipient cannot decrypt.

3. **keeps recipient payments isolated from other recipients**
   - Adds separate payments for recipient A and recipient B.
   - Verifies recipient B cannot decrypt A's handle and recipient A cannot decrypt B's handle.

4. **locks payment changes after approval and funding**
   - Adds payment, approves, and verifies adding another payment reverts.
   - Funds the run and verifies status is `Funded` (2).

5. **allows only the intended recipient to claim and rejects a second claim**
   - Outsider claim reverts.
   - Recipient claim succeeds.
   - Second claim reverts.
   - `hasClaimed` is true and run becomes `Completed` (3).

6. **rejects non-administrator lifecycle actions**
   - Outsider cannot create or cancel runs.

7. **prevents claims from cancelled runs and blocks cancelling funded runs**
   - Approves then cancels a run; funding and claiming revert.
   - Funds another run; cancelling reverts.

8. **enforces payroll lifecycle ordering and immutable approved runs**
   - Cannot approve a run with zero recipients.
   - Duplicate recipient payment reverts.
   - Cannot fund before approval.
   - Cannot approve twice.
   - Cannot add payments after approval.

9. **settles encrypted tokens on funding and claim without double spending**
   - Funds a two-recipient run (4000 + 6000) from administrator balance 1,000,000.
   - Administrator balance decrypts to 990,000.
   - Recipient A claims; second claim reverts.
   - Recipient A balance decrypts to 4000.
   - Recipient B cannot decrypt recipient A's token balance.

10. **requires the administrator to authorize the payroll contract as token operator**
    - Deploys a fresh token/payroll without `setOperator`.
    - Funding reverts until operator authorization exists.

11. **never emits plaintext payment amounts in events**
    - Inspects compiled contract ABI event inputs; no input name matches amount/value/salary/paymentAmount.
    - Emits a `PaymentAdded` event for a 7500 payment and verifies log data is empty (`0x`), confirming no amount data is present.

## FHEVM local testing notes

- Contracts inherit `ZamaBscConfig`; the FHEVM plugin maps chain ID 31337 to the local Zama configuration.
- `MockConfidentialToken` also inherits `ZamaBscConfig` so FHE operations work in local tests.
- Encrypted inputs are created with:
  ```ts
  fhevm.helpers.encryptUint64({ value, contractAddress, userAddress })
  ```
- Inputs are bound to contract address and signer. Do not reuse an encrypted input created for one contract address on a different contract; tests create fresh encrypted inputs when deploying a second contract.
- Trivial encryption (`FHE.asEuint64`) is not used in tests; the mock token mints from external encrypted input.
- Decryption checks use:
  ```ts
  fhevm.helpers.decryptUint64({ euint64, contractAddress, userAddress })
  ```
  Unauthorized users are expected to reject.

## Frontend unit tests

`npm run test` runs Vitest:

- `src/lib/chain.test.ts` — BNB testnet chain ID, short address, explorer URLs.
- `src/lib/display.test.ts` — run/payment/activity mapping, token amount formatting, error message extraction.
- `src/lib/wallet.test.ts` — curated wallet labels and expected chain check.
- `src/lib/verify.test.ts` — access-checker result mapping, decrypt error mapping, run query parsing.
- `src/lib/csv.test.ts` — CSV escaping and spreadsheet formula-injection protection.
- `src/lib/evidence.test.ts` — evidence file formatting.
- `src/lib/eventLabels.test.ts` — every contract event has a label.

Current result: 85 tests passing across 13 files (including server validation helpers).

## Frontend browser tests

`npm run test:e2e` runs Playwright on desktop Chromium and mobile Pixel 7 viewports:

- Landing page renders and Overview navigates to `/docs`.
- Docs sidebar switches to the How it works section and updates the hash.
- Dashboard wallet modal lists curated wallets, enters demo mode, creates a run, switches to recipient view, and reveals a payment.

- `e2e/responsive.spec.ts` checks `/`, `/docs`, `/app`, `/verify`, `/privacy`, `/terms` and `/workspace` at 360, 390, 768, 1024 and 1440 px wide: no horizontal overflow, a menu button at 1024 px and below, and the footer text. Screenshots go to `test-results/responsive/` (not committed). It runs once, on desktop Chromium.

Current result: 43 tests passing (6 smoke tests on two projects, 2 sidebar navigation tests, 35 responsive checks); the responsive and navigation specs are skipped on the mobile project by design.

## Frontend manual QA checklist

Run `npm run dev` and verify both routes.

### Landing page (`/`)

- [ ] Header navigation anchors scroll to correct sections.
- [ ] Mobile menu opens/closes and links navigate.
- [ ] Hero bar chart renders with staggered animation.
- [ ] CTA buttons navigate to `/app`.
- [ ] Problem, features, how-it-works, architecture, documentation, getting-started, FAQ, and footer sections render.
- [ ] FAQ accordion opens one item at a time and `aria-expanded` updates.
- [ ] Responsive layouts at 1050px, 860px, and 600px breakpoints.
- [ ] Reduced-motion preference disables animations.

### Dashboard (`/app`) — demo mode

- [ ] Without an injected wallet, connect wallet enters demo mode with clear feedback.
- [ ] Admin create run adds a local Draft run.
- [ ] Add encrypted payment increments recipient count and shows demo toast.
- [ ] Approve changes status to Approved; cancel changes to Cancelled.
- [ ] Fund changes Approved run to Funded.
- [ ] Recipient view shows payments; claim updates to Claimed.
- [ ] Reveal toggles mock amount and hide state.
- [ ] Activity panel shows public-only metadata.
- [ ] Run detail modal opens/closes and blocks actions appropriately.

### Dashboard — live mode

- [ ] Connect injected wallet; wrong network prompts switch to BNB testnet.
- [ ] Without `VITE_PAYFLOW_PAYROLL_ADDRESS`, live actions are blocked with configuration toast (no fake transactions).
- [ ] With contract configured on chain 97, admin view loads onchain runs and activity.
- [ ] Create run transaction succeeds and refreshes list.
- [ ] Add encrypted payment validates address/amount, encrypts, submits, refreshes modal and list.
- [ ] Approve requires recipients and updates status.
- [ ] Cancel is available only Draft/Approved.
- [ ] Fund checks/submits operator authorization if needed, then funds run; success toast links to BscScan.
- [ ] Recipient view loads only wallet-scoped payments.
- [ ] Claim submits transaction, updates status, toast links to BscScan.
- [ ] Reveal requests signed permit and decrypts authorized amount; unauthorized wallet fails with inline error.
- [ ] Activity feed event click opens BscScan transaction.
- [ ] Empty states show when no runs/payments/activity exist.

### UI states

- [ ] Loading states show for chain reads and action buttons.
- [ ] Error toasts use error styling and do not show success check icon.
- [ ] Success toasts include "View tx" when a hash exists.
- [ ] Form validation errors appear inline.
- [ ] Disabled buttons prevent double-submit.
- [ ] Mobile drawer and bottom navigation work.

## Adding contract tests

When changing security-sensitive code, add tests to `test/PrivatePayroll.ts` covering:

- Authorized admin success path.
- Non-admin rejection.
- Invalid lifecycle state rejection.
- ACL authorization and unauthorized decryption rejection.
- Duplicate claim / duplicate recipient rejection.
- Token transfer exactly once.
- Missing operator authorization rejection.
- Event payload privacy.

Use `deploy()` helper for tests that need a funded-ready token/payroll pair. It deploys `MockConfidentialToken`, mints encrypted balance to the administrator, deploys `PrivatePayroll(admin, token)`, and sets the payroll contract as an unlimited operator.

## Known test gaps

- No automated live-wallet/testnet e2e test (demo mode is covered).
- No Postgres-backed API integration tests yet (validation helpers are unit-tested; CI runs `db:migrate` against a Postgres service).
- No browser e2e coverage for `/workspace` yet.
- No test against the real BNB testnet confidential token interface.
- No fuzz/invariant testing.
- No gas profiling.
- No deep React component unit tests for every dashboard state.
- No wallet provider extension mocking (OKX/MetaMask/SubWallet/Phantom detection is unit-tested only at the label/chain level).

## Troubleshooting

### `InvalidSigner` on encrypted input

Encrypted input is bound to contract address and signer. Recreate the encrypted input for the target contract address and sender.

### `SenderNotAllowedToUseHandle`

The contract or caller was not granted ACL access to the handle. Check `FHE.allowThis`, `FHE.allow`, and `FHE.allowTransient` calls.

### `function returned an unexpected amount of data` in FHEVM tests

A contract using FHE operations may be missing `ZamaBscConfig` inheritance. Both `PrivatePayroll` and `MockConfidentialToken` inherit it.

### Frontend type/build failures

Run `npm run check` first. For contract TypeScript issues, run `npm run contracts:typecheck`.

### Added access and revert tests

22. **non-participant decrypts nothing** (payment, run total, funded flag, unclaimed amount).
23. **a recipient cannot decrypt another recipient's payment or any run-level value.**
24. **authorized parties can decrypt**: recipient and administrator the payment; administrator the total, flag and unclaimed amount.
25. **input validation**: duplicate recipient, zero-address recipient, payment after approval, approving an empty run.
26. **every administrator-only function reverts** for an outsider and for a recipient.
27. **claim before `openClaims` reverts**, even after funding was submitted.
28. **double claim, claim after the deadline, cancel after `openClaims` and early reclaim all revert.**
