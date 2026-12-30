# Security & Privacy

## Security model summary

PayFlow Private protects **payment amounts**, not the identity or timing of transactions.

- Amounts are stored as Zama FHEVM encrypted `euint64` handles.
- Access to encrypted handles is enforced by onchain ACL permissions.
- Public observers can verify payroll lifecycle and claim state.
- Wallet addresses, run IDs, timestamps, transaction hashes, counts, and statuses remain public.

Visual masking in the frontend is a UX treatment, not the security boundary.

## Privacy guarantees

### Encrypted payment amounts

- `addPayment` accepts an external encrypted input and converts it with `FHE.fromExternal`.
- The plaintext amount is never stored in contract storage.
- The encrypted handle is stored in `Payment.encryptedAmount`.
- The contract maintains an encrypted run total using FHE addition.

### ACL permissions

For each payment amount handle:

- `FHE.allowThis(amount)` — contract can use the handle.
- `FHE.allow(amount, recipient)` — recipient can decrypt their payment.
- `FHE.allow(amount, administrator)` — administrator can decrypt if needed.

Other wallets must fail to decrypt. Tests verify outsider and cross-recipient decryption failure.

### Who can decrypt what

| Data | Can decrypt |
| --- | --- |
| A recipient's payment amount | the payroll contract, that recipient, the administrator |
| Run total, funded flag, unclaimed amount | the payroll contract, the administrator |
| Token balances | the holder (and the token contract) |
| Public on-chain: recipient addresses, run status and counts, claimed true/false, timestamps, event logs, and the encrypted handles themselves (a handle is a reference and reveals nothing) | everyone |

Transfers between addresses are visible on-chain; only the amounts are hidden. In a run with a single recipient the run total is the same encrypted value as that recipient's payment, so that recipient can decrypt it as well.

For run totals:

- `FHE.allowThis(runTotal)` — contract can use the total for funding.
- `FHE.allow(runTotal, administrator)` — administrator can access the total handle.

For settlement calls:

- `FHE.allowTransient(total, confidentialToken)` grants temporary access only for the funding token call.
- `FHE.allowTransient(amount, confidentialToken)` grants temporary access only for the claim token call.

### Public events

Events never include plaintext payment amounts. Event payloads are limited to:

- Run IDs
- Recipient addresses
- Created timestamps
- Funding references (`bytes32`)
- Lifecycle transitions

Tests inspect the compiled ABI and emitted logs to verify no plaintext amount is present.

### Activity feed

The dashboard activity feed is derived from public contract events and maps only public metadata. It never queries or displays plaintext payment values.

## Threat model

### Assets to protect

- Payment amounts per recipient.
- Run totals.
- Recipient financial privacy against other recipients and public observers.
- Correctness of claim state and settlement.

### Adversaries considered

1. **Public observer** — reads chain state, events, and frontend public views.
2. **Other recipient** — has a wallet and valid ACL access to their own payment, but not others.
3. **Outsider wallet** — attempts to decrypt handles or call restricted functions.
4. **Malicious administrator?** — administrator is trusted for lifecycle and funding operations, but cannot claim recipient payments on behalf of recipients because `claim` uses `msg.sender`.
5. **Reentrant/malicious token** — settlement adapter is configured at deployment; claim state is updated before external token call.

### Not protected

- Wallet addresses and linkage.
- Timing of payroll creation, funding, and claims.
- Run status, recipient count, claimed count.
- Transaction graph and gas patterns.
- Offchain metadata (browser history, RPC provider logs, frontend host logs).
- Full transaction anonymity.

## Contract security controls

### Administrator authorization

- `administrator` is immutable and set at construction.
- `onlyAdministrator` guards create, addPayment, approve, fund, and cancel.
- Tests verify non-administrators are rejected.

### Lifecycle guards

- `addPayment`: Draft only; rejects zero address and duplicate recipient.
- `approvePayrollRun`: Draft only, requires at least one recipient.
- `fundPayrollRun`: Approved only.
- `claim`: Funded only.
- `cancelPayrollRun`: Draft or Approved only; funded/completed/cancelled runs cannot be cancelled.
- Run becomes Completed when `claimedCount == recipientCount`.

### Duplicate-claim prevention

- `Payment` stores `claimed` and `exists`.
- `claim` rejects unknown payments and already claimed payments.
- `payment.claimed = true` and `run.claimedCount += 1` happen **before** the external token transfer.
- If the token transfer reverts, the entire transaction reverts, rolling back claim state.
- Tests verify duplicate claim reverts and token balance is not increased twice.

### Settlement safety

- Funding keeps the run Approved. Claims open only after the administrator confirms the encrypted funded flag and calls `openClaims`; a failed funding therefore never burns the run or its recipients' claims. Cancelling a run that already pulled funds returns them to the administrator.
- The frontend revokes the token operator approval right after funding; it also expires after one hour.
- Claim sets claim state before external token call.
- Both use transient ACL access scoped to the confidential token.
- The token address is immutable and validated non-zero at construction.
- Funding requires the administrator to authorize the payroll contract as a token operator.
- If operator authorization or token balance is insufficient, the token call reverts and the whole transaction rolls back.

### Unknown run handling

- `_run(runId)` reverts with `InvalidRun` if `createdAt == 0`.
- View functions that require an existing run call `_run`.

## Frontend security

### Wallet handling

- The frontend never asks for or stores private keys or seed phrases.
- Only the injected wallet's active address and chain ID are read.
- Transactions are signed by the wallet.
- Decryption permits are signed by the wallet via EIP-712.
- Wallet and chain change subscriptions update app state.

### Live-mode integrity

- If a real wallet is connected on the wrong chain, live actions are blocked.
- If a real wallet is connected but no payroll contract address is configured, live actions are blocked with a configuration message.
- Demo mode is used only when no injected wallet exists or no contract address is configured.
- Demo actions are clearly labeled as demo mode.

### Secret handling

- `VITE_*` variables are browser-visible. Never place private keys or secret RPC credentials in them.
- `BNB_TESTNET_PRIVATE_KEY` belongs only in the deploy shell/CI secret store.
- `.env`, `.env.local`, and `vite.log` are ignored and must not be committed.

### XSS / input handling

- React escapes rendered strings by default.
- Recipient addresses are validated with viem `isAddress` before transactions.
- Amounts are parsed with viem `parseUnits`; invalid input is rejected inline.
- External links use `rel="noreferrer"` where opened in new tabs.

## Known limitations and risks

1. **Testnet and unaudited.** This code has not been audited and is not production-ready.
2. **Confidential token interface.** The contract targets the ERC-7984 transfer surface (the overloads that take an existing encrypted amount) and is tested against `MockConfidentialToken`. The app targets cUSDCMock on BNB testnet, whose `setOperator(address,uint48)` and `isOperator` were checked on-chain. Live wallet flows must be tested on BNB testnet.
3. **Mock token simplification.** `MockConfidentialToken` mirrors the parts of ERC-7984 that matter here (transfers clamp to 0 on an insufficient balance, plain `setOperator`/`isOperator`) but is not a production token. It exists only for local tests.
4. **Administrator trust.** A single administrator wallet controls a run and is granted decrypt access to payment amounts by design. The contract cannot check that funding succeeded because the result is encrypted: the administrator must decrypt the funded flag before `openClaims`. The app enforces this; the contract trusts the administrator. The claim window is a 90-day constant. Workspace roles and treasury approvals are off-chain and not enforced on-chain.
5. **Public metadata.** Addresses, timing, counts, and statuses remain public.
6. **No indexer.** Activity feed reads events directly from RPC; large ranges may be slow or limited. Use `VITE_PAYFLOW_DEPLOY_BLOCK`.
7. **SDK/relayer dependency.** Reveal requires `@fhevm/sdk` WASM runtime and Zama relayer availability.
8. **No recovery/upgrade path.** Contract is immutable. A bug requires redeployment and migration.
9. **No compliance controls.** No allowlists, sanctions screening, audit disclosure, or tax reporting.

## Deployment security checklist

Before deploying to BNB testnet:

- [ ] Confirm the confidential token address and verify its ERC-7984 interface.
- [ ] Confirm `PrivatePayroll` constructor receives the intended administrator and token addresses.
- [ ] Use a dedicated testnet administrator wallet with limited funds.
- [ ] Never use a production wallet for this testnet milestone.
- [ ] Run `npm run contracts:test` and confirm all tests pass.
- [ ] Run `npm run check`, `npm run build`, and `npm run contracts:typecheck`.
- [ ] Deploy with `PAYFLOW_CONFIDENTIAL_TOKEN_ADDRESS` set in the shell only.
- [ ] Verify deployed address and administrator on BscScan.
- [ ] Configure `.env.local` with contract address, RPC URL, and deploy block.
- [ ] Perform a small funding/claim/reveal rehearsal with test wallets.
- [ ] Confirm unauthorized wallets cannot decrypt.
- [ ] Confirm events contain no plaintext amounts on BscScan.

## Workspace backend security

The roadmap workspace API adds offchain state in PostgreSQL:

- Wallet sign-in uses a one-time nonce and EIP-191 signature verification; sessions are opaque random tokens stored hashed with expiry.
- Role checks enforce `owner`, `admin`, `treasurer`, and `viewer` permissions per organization.
- Compliance report summaries and treasury approval metadata reject sensitive key names (`amount`, `salary`, `compensation`, `wage`, `rate`, `plaintext`). Never store plaintext payroll amounts in Postgres.
- Treasury policy checks gate dashboard funding/reclaim actions when a workspace session and organization are configured.
- API hardening: CORS allowlist, security headers, request rate limiting, body size limit, expired auth cleanup, health endpoint, and optional webhook/email notification delivery with timeout.
- Production still requires HTTPS termination, secret management for `DATABASE_URL`/`RESEND_API_KEY`/webhook secrets, database backups, monitoring, and external security review.

## Reporting

This is a hackathon/testnet project. If you find a security or privacy issue, document reproduction steps and affected files/functions before proposing a fix. For contract changes, include regression tests in `test/PrivatePayroll.ts`.
