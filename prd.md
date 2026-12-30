# Product Requirements Document (PRD)

## Product

**PayFlow Private** — confidential payroll and contractor-payment application for Web3 teams and DAOs.

## Document status

Phase 2 implementation baseline. This PRD expands the original [requirements.md](requirements.md) into product, scope, functional, privacy, and success requirements for the confidential payroll protocol milestone.

## Problem statement

Onchain payroll is publicly inspectable by default. A normal token transfer publishes the recipient, asset, and exact amount. For teams and DAOs, that turns compensation into public data:

- Contributor rates and salaries become visible and comparable.
- Payment history exposes contractor relationships and retention patterns.
- Teams must choose between public settlement and private offchain payroll.
- Contributors lose negotiating privacy even when they want self-custodial payment.

Public chains provide verifiability, but verifiability does not require exposing financial amounts.

## Product vision

Make confidential payroll feel like a normal payroll workflow:

- Administrators create, approve, fund, and track runs.
- Recipients claim and decrypt their own payment. Other recipients are not authorized to decrypt it.
- Public observers can verify lifecycle and claim state.
- Amounts stay encrypted end to end.
- Privacy is enforced by the contract, not by visual masking.

## Goals

1. Keep payment amounts encrypted in contract storage and token settlement.
2. Enforce access to encrypted values through FHE ACL permissions (the contract, the recipient and the administrator).
3. Provide a complete payroll lifecycle with administrator controls and duplicate-claim protection.
4. Provide a responsive frontend for administrators and recipients on BNB Smart Chain testnet.
5. Replace mock fund, claim, and reveal actions with real wallet transactions and authorized Zama decryption requests.
6. Make public metadata and activity verifiable without plaintext amounts.
7. Keep a demo fallback so reviewers can inspect the product without a wallet.

## Non-goals

The following are explicitly out of scope for this milestone:

- Organization/workspace account management.
- Notifications and email delivery.
- Tax, HR, identity, KYC, or compliance reporting.
- Advanced treasury management, multi-approver policies, or accounting exports.
- Fiat on/off ramps.
- Mainnet production hardening or audit.
- Full transaction anonymity. Wallet addresses and timing remain public.

## Target users and personas

### 1. Treasury administrator

**Context:** Runs payroll for a DAO or onchain team.

**Needs:**
- Create a run and add recipients with encrypted amounts.
- Approve and lock a run before funding.
- Fund the run from an administrator wallet without revealing the total publicly.
- Track recipient counts, claimed counts, and public lifecycle events.
- Cancel runs before funding.
- Reveal an authorized recipient amount when needed.

**Success:** Can complete a payroll run lifecycle on BNB testnet without plaintext amounts appearing in public events.

### 2. Recipient / contributor

**Context:** Works for a DAO or onchain team and is paid in a confidential token.

**Needs:**
- See which runs include their wallet.
- Claim a funded payment.
- Request an authorized decryption to reveal their own amount.
- Trust that other recipients cannot see their payment.

**Success:** Can claim and reveal their own payment while another recipient wallet cannot decrypt it.

### 3. Public observer / reviewer

**Context:** Wants to verify payroll activity without seeing salaries.

**Needs:**
- See run statuses, counts, timestamps, and claim events.
- Confirm that no plaintext amount is emitted in events.

**Success:** Can inspect activity and contract state without learning any payment value.

### 4. Hackathon judge

**Context:** Evaluates use of Zama FHEVM and BNB Chain.

**Needs:**
- Clear problem/solution narrative.
- Real encrypted state and authorized decryption, not UI-only masking.
- Security tests and a deployable path.

## User stories

### Administrator

- As an administrator, I can connect an injected wallet and switch to BNB testnet.
- As an administrator, I can create a draft payroll run.
- As an administrator, I can add a recipient address and an encrypted payment amount to a draft run.
- As an administrator, I cannot add payments after approval.
- As an administrator, I can approve a run only when it has at least one recipient.
- As an administrator, I can fund an approved run by authorizing the payroll contract as a confidential-token operator.
- As an administrator, I can cancel a draft or approved run, but not a funded, completed, or cancelled run.
- As an administrator, I can view onchain runs and public activity.
- As an administrator, I can request an authorized decryption for a recipient payment.

### Recipient

- As a recipient, I can connect my wallet and see only payments that include my address.
- As a recipient, I can claim a payment from a funded run.
- As a recipient, I cannot claim the same payment twice.
- As a recipient, I cannot claim from a draft, approved, cancelled, or completed run.
- As a recipient, I can reveal my own payment amount through a signed Zama decryption permit.
- As a recipient, I cannot decrypt another recipient's payment.

### Observer

- As an observer, I can read public run status and claim counts.
- As an observer, I never see plaintext payment amounts in events or public views.

## Functional requirements

### FR-1 Payroll lifecycle

The contract must implement the states:

```text
Draft → Approved → Funded → Completed
  │         │
  └─────────┴──→ Cancelled
```

- `createPayrollRun` creates a Draft run.
- `addPayment` is allowed only in Draft.
- `approvePayrollRun` requires Draft with `recipientCount > 0`.
- `fundPayrollRun` requires Approved.
- `claim` requires Funded.
- A run becomes Completed when all recipients have claimed.
- `cancelPayrollRun` is allowed only in Draft or Approved.

### FR-2 Administrator authorization

- Only the immutable administrator can create runs, add payments, approve, fund, or cancel.
- Unauthorized callers must be rejected.

### FR-3 Encrypted payment records

- Each payment stores an encrypted `euint64` amount.
- Adding a payment accepts an external encrypted input and proof via `FHE.fromExternal`.
- The contract grants ACL access to itself, the recipient, and the administrator.
- The contract maintains an encrypted run total via FHE addition.

### FR-4 Funding and settlement

- `fundPayrollRun` pulls the encrypted run total from the administrator into the contract through the confidential token `confidentialTransferFrom`.
- The administrator must first authorize the payroll contract as an operator on the confidential token.
- `claim` transfers the recipient's encrypted payment from the contract to the recipient through `confidentialTransfer`.

### FR-5 Claim tracking and duplicate prevention

- Payment records include `claimed` and `exists` flags.
- Duplicate recipients in a run are rejected.
- Unknown payments are rejected.
- Second claims are rejected.
- Claim state is recorded before external token transfer to avoid reentrancy.

### FR-6 Event privacy

- Events may expose run IDs, recipients, statuses, counts, funding references, and encrypted handles.
- Events must never expose plaintext payment amounts.

### FR-7 Frontend routes

- `/` — landing page with Overview, How It Works, Features, Architecture, Documentation, Getting Started, and FAQ sections.
- `/app` — dashboard with administrator view and recipient role toggle.

### FR-8 Frontend wallet layer

- Connect injected browser wallet.
- Detect BNB testnet (chain ID 97).
- Request chain switch and add chain when missing.
- Subscribe to chain and account changes.
- Read active address and chain ID without exposing private keys.
- Fall back to demo mode when no provider or contract address is configured.

### FR-9 Live dashboard actions

- Create payroll run (real transaction in live mode).
- Add encrypted payment using `@fhevm/sdk` encryption.
- Approve payroll run.
- Cancel payroll run.
- Fund payroll run with automatic operator authorization if needed.
- Claim payment.
- Reveal authorized amount using signed decryption permit.
- Show transaction pending, success, and error feedback with explorer links.

### FR-10 Activity feed

- Load public contract events for the configured contract.
- Support bounded scanning with `VITE_PAYFLOW_DEPLOY_BLOCK`.
- Show only public metadata and link to transaction explorer.

### FR-11 Responsive and accessible UI

- Desktop sidebar; mobile top bar and bottom navigation.
- Tables become stacked cards on mobile.
- Loading, empty, error, success, pending, encrypted, revealing, claimable, and claimed states.
- Focus-visible styles and reduced-motion support.

## Privacy requirements

1. Do not expose plaintext payroll values in public activity lists.
2. Mask confidential values by default.
3. Use explicit privacy labels for encrypted and authorized states.
4. Treat contract ACL permissions as the security boundary, not visual masking.
5. Ensure only the contract, the recipient and the administrator can decrypt a payment.
6. Ensure cancelled runs cannot be claimed.
7. Ensure events and public metadata never include plaintext amounts.

## Non-functional requirements

- **Type safety:** `tsc --noEmit` and Hardhat typecheck pass.
- **Buildability:** production Vite build succeeds.
- **Testability:** contract tests run locally through Hardhat + FHEVM plugin.
- **Compatibility:** BNB Smart Chain testnet chain ID 97; BSC testnet Zama configuration.
- **Performance:** activity feed bounded to latest events; optional deploy block for range scanning.
- **Resilience:** RPC/data load failures produce visible error feedback; demo fallback remains usable.
- **Maintainability:** contract ABI and client helpers centralized in `src/lib/privatePayroll.ts`.

## Success metrics

- 100% of security-critical contract test cases pass.
- No plaintext payment amount appears in contract event ABI or emitted logs.
- Cross-recipient decryption attempts fail.
- Duplicate claims fail and do not move tokens twice.
- A full admin lifecycle and recipient claim can be demonstrated on BNB testnet.
- Frontend builds cleanly and runs both in live wallet mode and demo mode.

## Milestones

### Phase 1 — Frontend prototype

- Responsive landing page and dashboard.
- Mock wallet, payroll, reveal, and claim interactions.
- Visual system and responsive navigation.

### Phase 2 — Confidential payroll protocol

- Solidity contract scaffold and lifecycle.
- Zama Hardhat environment and BNB testnet config.
- Security-critical contract tests.
- Wallet layer and BNB testnet detection.
- Real fund/claim/reveal integration.
- Admin create/add/approve/cancel flows.
- Real activity feed.
- Confidential token settlement adapter.
- UI polish and palette alignment.

### Phase 3 — Testnet rehearsal and hardening

- Deploy to BNB testnet with pinned confidential token interface.
- End-to-end rehearsal with real test wallets.
- Improve transaction history and audit views.
- Add frontend integration/e2e tests.

### Phase 4 — Team features

- Organization accounts.
- Notifications.
- Compliance and reporting.
- Advanced treasury features.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| BNB testnet confidential token interface differs from ERC-7984 assumptions | Pin and verify the token ABI before deployment; mock token tests exercise the adapter contract boundary. |
| Decryption flow requires relayer/SDK availability | Lazy-load SDK runtime, show inline error, allow retry. |
| RPC event range is too large | Support `VITE_PAYFLOW_DEPLOY_BLOCK` and cap recent activity. |
| Demo mode mistaken for live privacy | Explicit demo/live status messaging, no fake transaction claims in live wallet mode without contract config. |
| Testnet-only software used with real funds | Clear testnet labeling, security docs, deployment checklist. |
| Operator authorization confusing | Frontend checks `isOperator` and submits `setOperator` automatically before first funding transaction. |
